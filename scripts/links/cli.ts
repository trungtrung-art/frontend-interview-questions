import { appendFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkAll, collectLinks, formatReport, type LinkRef } from './check-links';

const root = fileURLToPath(new URL('../../', import.meta.url));

async function main(): Promise<number> {
  let links: LinkRef[];
  try {
    links = collectLinks(join(root, 'content'));
  } catch (e) {
    console.error(`✗ ${(e as Error).message}`);
    return 1;
  }
  const report = formatReport(links, await checkAll(links));
  console.log(report.text);
  if (process.env.GITHUB_ACTIONS) for (const a of report.annotations) console.log(a);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, report.markdown);
  // Spec mục 5: link chết chỉ là cảnh báo, không làm job đỏ.
  return 0;
}

void main().then((code) => {
  process.exitCode = code;
});
