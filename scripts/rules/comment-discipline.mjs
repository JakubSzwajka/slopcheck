// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Jakub Szwajka

import { isCommentException } from "./comment-directives.mjs";

export const COMMENT_DISCIPLINE_MESSAGE =
  "Rework this comment: remove it if it restates the code; prefer a clearer name, type, constant, assertion, or test. Keep only a necessary, non-obvious why in one line beside the constrained code.";

const groupComments = (sourceCode) => {
  const groups = [];
  for (const comment of sourceCode.getAllComments()) {
    if (comment.type !== "Line" && comment.type !== "Block") continue;
    const group = groups.at(-1);
    const previous = group?.at(-1);
    const continuesLines =
      comment.type === "Line" &&
      previous?.type === "Line" &&
      comment.loc.start.line === previous.loc.end.line + 1 &&
      /^(?:\r\n|[\n\r\u2028\u2029])[\t ]*$/u.test(
        sourceCode.text.slice(previous.range[1], comment.range[0]),
      );
    if (continuesLines) group.push(comment);
    else groups.push([comment]);
  }
  return groups;
};

const contains = (outer, inner) => outer[0] <= inner[0] && inner[1] <= outer[1];
const intersects = (first, second) => first[0] < second[1] && second[0] < first[1];

const decoratedArea = (node) => {
  if (!node.decorators?.length) return null;
  const contentStart = node.key?.range?.[0] ?? node.id?.range?.[0] ?? node.range[1];
  return [node.decorators[0].range[0], contentStart];
};

export const commentDisciplineRule = {
  meta: {
    type: "suggestion",
    docs: { description: "Keep comments local, short, and limited to necessary rationale." },
    messages: { rework: COMMENT_DISCIPLINE_MESSAGE },
    schema: [],
  },

  create(context) {
    const sourceCode = context.sourceCode;
    const allowed = [];
    const forbidden = [];

    const functionBody = (node) => {
      if (node.type === "ArrowFunctionExpression" && node.expression) {
        const arrow = sourceCode
          .getTokens(node)
          .findLast((token) => token.value === "=>" && token.range[1] <= node.body.range[0]);
        const bodyStart = arrow?.range[1] ?? node.body.range[0];
        allowed.push([bodyStart, node.range[1]]);
        forbidden.push([node.range[0], bodyStart]);
        return;
      }
      allowed.push(node.body.range);
      forbidden.push([node.range[0], node.body.range[0]]);
    };
    const classHeader = (node) => forbidden.push([node.range[0], node.body.range[0]]);
    const whole = (node) => forbidden.push(node.range);
    const decorated = (node) => {
      const range = decoratedArea(node);
      if (range) forbidden.push(range);
    };
    const method = (node) => {
      decorated(node);
      if (node.value?.type === "TSEmptyBodyFunctionExpression") whole(node);
    };

    return {
      ArrowFunctionExpression: functionBody,
      FunctionDeclaration: functionBody,
      FunctionExpression: functionBody,
      ClassBody: (node) => allowed.push(node.range),
      ClassDeclaration: classHeader,
      ClassExpression: classHeader,
      MethodDefinition: method,
      TSAbstractMethodDefinition: method,
      PropertyDefinition: decorated,
      Decorator: whole,
      TSDeclareFunction: whole,
      TSEmptyBodyFunctionExpression: whole,
      TSInterfaceBody: whole,
      TSInterfaceDeclaration: whole,
      TSModuleBlock: whole,
      TSTypeAliasDeclaration: whole,
      TSTypeLiteral: whole,
      "Program:exit"(program) {
        const firstCodeStart =
          sourceCode.getFirstToken(program)?.range[0] ?? sourceCode.text.length;
        for (const group of groupComments(sourceCode)) {
          if (group.every((comment) => isCommentException(comment, firstCodeStart))) continue;
          const first = group[0];
          const last = group.at(-1);
          const range = [first.range[0], last.range[1]];
          const local =
            first.loc.start.line === last.loc.end.line &&
            allowed.some((area) => contains(area, range)) &&
            !forbidden.some((area) => intersects(area, range));
          if (local) continue;
          context.report({
            loc: { start: first.loc.start, end: last.loc.end },
            messageId: "rework",
          });
        }
      },
    };
  },
};
