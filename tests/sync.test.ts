import { beforeAll, describe, expect, it } from "vitest";
// @ts-ignore plain JS helper
import { as, makeDb, rpc } from "../scripts/fake-db.mjs";
import { memoryDisk, Store } from "../lib/store";
import { syncOnce, type Transport } from "../lib/sync";
import { templateRecords } from "../lib/template";
import { setDone } from "../lib/habits";

let db: any, alice = "", bob = "";
const signup = async (email: string) => (await db.query("insert into auth.users (email) values ($1) returning id", [email])).rows[0].id as string;
const net = (user: string, link = { on: true, loseReply: false }): Transport => ({
  push: async (changes) => {
    if (!link.on) throw new Error("fetch failed");
    await rpc(db, user, "push_records", { changes });
    if (link.loseReply) { link.loseReply = false; throw new Error("fetch failed"); }
  },
  pull: async (after) => { if (!link.on) throw new Error("fetch failed"); return rpc(db, user, "pull_records", { after, page: 50 }); },
});
const device = async (disk = memoryDisk()) => { const s = new Store(disk); await s.load(); s.seed(templateRecords()); return s; };
const count = async (user: string, where = "true") => (await as(db, user, `select count(*)::int as n from records where ${where}`))[0].n;

beforeAll(async () => { db = await makeDb(); alice = await signup("alice@test.dev"); });

describe("sign-ups", () => {
  it("are closed after the owner, until invited", async () => {
    await expect(signup("bob@test.dev")).rejects.toThrow("Sign-ups are off");
    await rpc(db, alice, "set_invites", { enabled: false, emails: ["bob@test.dev"] });
    await expect(signup("bob@test.dev")).rejects.toThrow("Sign-ups are off");
    await rpc(db, alice, "set_invites", { enabled: true, emails: ["Bob@test.dev"] });
    await expect(signup("eve@test.dev")).rejects.toThrow("Sign-ups are off");
    bob = await signup("bob@test.dev");
    expect((await rpc(db, bob, "get_invites")).owner).toBe(false);
    await expect(rpc(db, bob, "set_invites", { enabled: true, emails: ["eve@test.dev"] })).rejects.toThrow("Owner only");
    await expect(as(db, bob, "select * from invites")).rejects.toThrow("permission denied");
    await expect(as(db, bob, "update app_config set owner = auth.uid()")).rejects.toThrow("permission denied");
  });
});

describe("offline then sync", () => {
  it("keeps every offline entry, once", async () => {
    const link = { on: false, loseReply: false };
    const disk = memoryDisk();
    let phone = await device(disk);
    for (let i = 0; i < 120; i++) phone.put("task", { title: `t${i}`, done: false }, `t${i}`);
    setDone(phone, "h1", "2027-01-01", true);
    await expect(syncOnce(phone, net(alice, link))).rejects.toThrow();
    await phone.flushed();
    phone = await device(disk); // app closed and reopened, still offline
    expect(phone.all("task")).toHaveLength(120);
    link.on = true; link.loseReply = true; // server saved it but the answer never arrived
    await expect(syncOnce(phone, net(alice, link))).rejects.toThrow();
    await syncOnce(phone, net(alice, link));
    expect(phone.dirty()).toHaveLength(0);
    expect(await count(alice, "type = 'task'")).toBe(120);
    const mac = await device();
    await syncOnce(mac, net(alice));
    expect(mac.all("task")).toHaveLength(120);
    expect(mac.get("hl:h1:2027-01-01")?.done).toBe(true);
  });

  it("merges edits from two devices field by field, and the same habit tap does not duplicate", async () => {
    const phone = await device(), mac = await device();
    await syncOnce(phone, net(alice)); await syncOnce(mac, net(alice));
    phone.put("task", { title: "renamed on phone" }, "t1");
    await new Promise((r) => setTimeout(r, 5));
    mac.put("task", { done: true }, "t1");
    setDone(phone, "h2", "2027-01-02", true); setDone(mac, "h2", "2027-01-02", true);
    await syncOnce(phone, net(alice)); await syncOnce(mac, net(alice)); await syncOnce(phone, net(alice));
    for (const d of [phone, mac]) expect(d.get("t1")).toMatchObject({ title: "renamed on phone", done: true });
    expect(await count(alice, "id = 'hl:h2:2027-01-02'")).toBe(1);
  });

  it("a fresh device never overwrites your edits with the template", async () => {
    const phone = await device();
    await syncOnce(phone, net(alice));
    phone.put("area", { name: "Renamed" }, "area-learn"); phone.remove("area-family");
    await syncOnce(phone, net(alice));
    const mac = await device();
    await syncOnce(mac, net(alice));
    expect(mac.get("area-learn")?.name).toBe("Renamed");
    expect(mac.get("area-family")).toBeUndefined();
    await syncOnce(phone, net(alice));
    expect(phone.get("area-learn")?.name).toBe("Renamed");
  });
});

describe("privacy between two users", () => {
  it("neither can read or write the other's rows", async () => {
    expect(await count(bob)).toBe(0);
    expect(await rpc(db, bob, "pull_records", { after: 0 })).toEqual([]);
    await rpc(db, bob, "push_records", { changes: [{ id: "t1", type: "task", data: { title: "bob" }, stamps: { title: 9e15 } }] });
    expect((await as(db, alice, "select data->>'title' as t from records where id = 't1'"))[0].t).toBe("renamed on phone");
    expect(await as(db, bob, "update records set data = '{}' where user_id = $1 returning id", [alice])).toEqual([]);
    expect(await as(db, bob, "delete from records where user_id = $1 returning id", [alice])).toEqual([]);
    await expect(as(db, bob, "insert into records (user_id, id, type) values ($1, 'z', 'task')", [alice])).rejects.toThrow("row-level security");
    await rpc(db, alice, "set_secret", { secret_name: "outlook", secret_value: "cipher" });
    expect(await rpc(db, bob, "get_secret", { secret_name: "outlook" })).toBeNull();
    expect(await rpc(db, alice, "get_secret", { secret_name: "outlook" })).toBe("cipher");
  });
  it("signed-out visitors get nothing", async () => {
    expect(await as(db, null, "select * from records")).toEqual([]);
    await expect(rpc(db, null, "push_records", { changes: [] })).rejects.toThrow("permission denied");
    await expect(as(db, null, "select * from invites")).rejects.toThrow("permission denied");
  });
});
