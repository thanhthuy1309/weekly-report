import { describe, expect, it } from "vitest";
import { ROADMAP_ITEMS, type RoadmapData } from "./roadmap";
import { currentQuarter, dueAlerts, groupTasks, memberKeys, mondayOf, weekItems, weeksOfQuarter } from "./roadmapWeeks";

const EMPTY: RoadmapData = { progress: {}, subs: [] };
const ids = (d: RoadmapData, k: "m1" | "m2" | "m3", w: string, today: string, g?: string) =>
  weekItems(d, k, w, today)
    .filter((x) => !g || x.group === g)
    .map((x) => x.item.id);

describe("chia tuần", () => {
  it("tuần từ Thứ Hai đến Chủ Nhật", () => {
    expect(mondayOf("2027-01-03")).toBe("2026-12-28");
    expect(mondayOf("2027-01-04")).toBe("2027-01-04");
  });
  it("tuần vắt qua hai quý có ở cả hai, cả năm đủ 53 tuần", () => {
    expect(weeksOfQuarter(1)[0]).toBe("2026-12-28");
    expect(weeksOfQuarter(1).at(-1)).toBe("2027-03-29");
    expect(weeksOfQuarter(2)[0]).toBe("2027-03-29");
    expect(weeksOfQuarter(4).at(-1)).toBe("2027-12-27");
    expect(new Set([1, 2, 3, 4].flatMap((q) => weeksOfQuarter(q as 1))).size).toBe(53);
  });
  it("mọi việc lộ trình đều nằm trong một tuần được hiện", () => {
    const weeks = new Set([1, 2, 3, 4].flatMap((q) => weeksOfQuarter(q as 1)));
    for (const i of ROADMAP_ITEMS) expect(weeks.has(mondayOf(i.due))).toBe(true);
  });
  it("quý mặc định khi ở ngoài năm 2027", () => {
    expect(currentQuarter("2026-12-31")).toBe(1);
    expect(currentQuarter("2027-07-01")).toBe(3);
    expect(currentQuarter("2028-01-05")).toBe(4);
  });
});

describe("việc lộ trình theo tuần", () => {
  it("tuần hiện tại có thêm việc quá hạn và việc trong 14 ngày tới, không lặp ở tuần khác", () => {
    const today = "2027-01-12";
    expect(ids(EMPTY, "m1", "2027-01-11", today, "late")).toEqual(["a01", "a02", "a03"]);
    expect(ids(EMPTY, "m1", "2027-01-11", today, "due")).toEqual(["a04"]);
    expect(ids(EMPTY, "m1", "2027-01-11", today, "soon")).toEqual(["a05", "a06"]);
    expect(ids(EMPTY, "m1", "2027-01-04", today)).toEqual(["a02", "a03"]);
    expect(ids(EMPTY, "m2", "2027-01-11", today, "due")).toEqual([]);
  });
  it("việc đã xong không bị báo quá hạn nhưng vẫn ở tuần có hạn", () => {
    const d: RoadmapData = { progress: { a03: { status: "DONE", note: "", updated_at: "", updated_by_name: "" } }, subs: [] };
    expect(ids(d, "m1", "2027-01-11", "2027-01-12", "late")).toEqual(["a01", "a02"]);
    expect(ids(d, "m1", "2027-01-04", "2027-01-12")).toContain("a03");
  });
});

describe("cảnh báo đầu trang", () => {
  const alerts = (d: RoadmapData, k: "m1" | "m2" | "m3", today: string) => dueAlerts(d, k, today).map((a) => [a.item.id, a.daysLate]);
  it("gồm việc hôm nay và quá hạn, không gồm việc sắp tới", () => {
    expect(alerts(EMPTY, "m1", "2026-12-31")).toEqual([]);
    expect(alerts(EMPTY, "m1", "2027-01-04")).toEqual([["a01", 1], ["a02", 0]]);
    expect(alerts(EMPTY, "m2", "2027-01-04")).toEqual([["a02", 0]]);
  });
  it("ai xong mục con của mình thì hết bị nhắc, người khác vẫn bị nhắc", () => {
    const sub = (id: string, owner: "m2" | "m3", status: "DONE" | "TODO") => ({ id, item_id: "a02", title: id, owner, status, updated_at: "", updated_by_name: "" });
    const d: RoadmapData = { progress: {}, subs: [sub("a02.1", "m2", "DONE"), sub("a02.2", "m3", "TODO")] };
    expect(alerts(d, "m2", "2027-01-05")).toEqual([]);
    expect(alerts(d, "m3", "2027-01-05")).toEqual([["a02", 1]]);
  });
});

describe("ghép thành viên", () => {
  const members = [
    { member_id: "M01", name_vn: "Trần Thị Thanh Thùy" },
    { member_id: "M02", name_vn: "Thái Thanh Nhã" },
    { member_id: "M03", name_vn: "Đoàn Hoài Thanh" },
  ];
  it("theo tên gọi, kể cả khi tên đệm trùng tên người khác", () => {
    expect([...memberKeys(members)].sort()).toEqual([["M01", "m1"], ["M02", "m3"], ["M03", "m2"]]);
  });
  it("trùng tên gọi thì không ghép", () => {
    expect([...memberKeys([...members, { member_id: "M04", name_vn: "Lê Thanh" }]).values()]).not.toContain("m2");
  });
  it("chia công việc cho đúng người, bỏ người ngoài lộ trình", () => {
    const t = (member_id: string) => ({ member_id, client: "C", task_name: member_id, status: "DONE" });
    const g = groupTasks([t("M02"), t("M03"), t("M99")], members);
    expect([g.m1.length, g.m2.map((x) => x.task_name), g.m3.map((x) => x.task_name)]).toEqual([0, ["M03"], ["M02"]]);
  });
});
