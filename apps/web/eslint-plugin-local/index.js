"use strict";

/**
 * Prevents non-NEXT_PUBLIC_ env vars from being read in "use client" components.
 * Anything not prefixed NEXT_PUBLIC_ is server-side only and must never reach
 * the browser bundle. This rule enforces that boundary statically.
 */
const noClientEnvWithoutNextPublic = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow non-NEXT_PUBLIC_ env vars in 'use client' components",
    },
    messages: {
      unsafeEnvAccess:
        "process.env.{{key}} is not safe in a client component. " +
        "Only NEXT_PUBLIC_* variables reach the browser. " +
        "Move this to a server component, server action, or route handler.",
    },
    schema: [],
  },

  create(context) {
    let isClientComponent = false;

    return {
      Program(node) {
        const first = node.body[0];
        if (
          first &&
          first.type === "ExpressionStatement" &&
          first.expression.type === "Literal" &&
          first.expression.value === "use client"
        ) {
          isClientComponent = true;
        }
      },

      MemberExpression(node) {
        if (!isClientComponent) return;

        // Matches: process.env.KEY  or  process.env["KEY"]
        const obj = node.object;
        if (
          obj.type !== "MemberExpression" ||
          obj.object.type !== "Identifier" ||
          obj.object.name !== "process" ||
          obj.property.type !== "Identifier" ||
          obj.property.name !== "env"
        ) {
          return;
        }

        const prop = node.property;
        let envKey = null;
        if (prop.type === "Identifier" && !node.computed) {
          envKey = prop.name;
        } else if (
          prop.type === "Literal" &&
          typeof prop.value === "string"
        ) {
          envKey = prop.value;
        }

        if (envKey && !envKey.startsWith("NEXT_PUBLIC_")) {
          context.report({
            node,
            messageId: "unsafeEnvAccess",
            data: { key: envKey },
          });
        }
      },
    };
  },
};

module.exports = {
  rules: {
    "no-client-env-without-next-public": noClientEnvWithoutNextPublic,
  },
};
