import { parseCourses } from "./data.ts";
export function portalText(input: string) {
  const rows = [];
  const data = input.replace(/\u00a0/g, " ");
  const blocks = data.split(
    /(?=^[ \t]*[A-Za-z0-9][A-Za-z0-9._/()-]{0,39}[ \t]+[-–—][ \t]+)/m,
  );
  for (const block of blocks) {
    const title = block.match(
      /^[ \t]*([A-Za-z0-9][A-Za-z0-9._/()-]{0,39})[ \t]+[-–—][ \t]+(.+?)(?=\s+Slot\s*:|\r?$)/im,
    );
    if (!title) continue;
    const count = block.match(/(\d+)\s*\/\s*(\d+)\s+classes\b/i);
    if (!count) continue;
    rows.push({
      code: title[1],
      name: title[2],
      a: count[1],
      h: count[2],
      slot: block.match(/Slot\s*:\s*([^\n\r]+?)(?=\s+Attendance|\r?$)/im)?.[1],
    });
  }
  if (rows.length !== (data.match(/\d+\s*\/\s*\d+\s+classes\b/gi) ?? []).length)
    throw Error("Incomplete selection");
  return parseCourses(rows);
}
