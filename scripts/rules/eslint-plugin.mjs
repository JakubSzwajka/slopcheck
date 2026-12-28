import { commentDisciplineRule } from "./comment-discipline.mjs";
import { noBrokenRelativeLinksRule } from "./no-broken-relative-links.mjs";

export const repoRules = {
  meta: { name: "repo-rules" },
  rules: {
    "comment-discipline": commentDisciplineRule,
    "no-broken-relative-links": noBrokenRelativeLinksRule,
  },
};
