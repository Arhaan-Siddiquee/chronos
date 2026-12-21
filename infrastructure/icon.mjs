import { writeFileSync, readFileSync } from "node:fs";
let svg = readFileSync("apps/web/mark.svg", "utf8")
  .replace(
    "><g",
    '><rect width="96" height="96" fill="#0c1719" rx="20"/><g transform="translate(10 10) scale(.79)"><g',
  )
  .replace("</svg>", "</g></svg>");
writeFileSync("apps/desktop/icon.svg", svg);
