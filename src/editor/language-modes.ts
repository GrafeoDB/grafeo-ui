/**
 * CodeMirror 6 language modes for the six query languages: simple stream parsers for
 * keywords, strings, numbers, comments, variables and punctuation, plus label and
 * relationship types (an identifier right after a colon) in GQL and Cypher.
 */

import { StreamLanguage, type StreamParser } from "@codemirror/language";
import type { Extension } from "@codemirror/state";

export type LanguageId = "gql" | "cypher" | "gremlin" | "graphql" | "sparql" | "sql";

export const LANGUAGES: { id: LanguageId; name: string }[] = [
  { id: "gql", name: "GQL" },
  { id: "cypher", name: "Cypher" },
  { id: "gremlin", name: "Gremlin" },
  { id: "graphql", name: "GraphQL" },
  { id: "sparql", name: "SPARQL" },
  { id: "sql", name: "SQL/PGQ" },
];

interface SimpleState {
  inString: false | '"' | "'";
  inComment: boolean;
  /** The last token was a colon directly followed by an identifier: that identifier is a type. */
  typeNext: boolean;
  /**
   * The open brackets, innermost last, as a string (immutable, so a copied state never shares it). A colon right
   * inside `{` separates a key from its value; inside `(` or `[`, or outside any bracket, it starts a label.
   */
  brackets: string;
}

const OPENING: Record<string, string> = { ")": "(", "]": "[", "}": "{" };

interface ParserOptions {
  lineComment?: string[];
  variablePrefix?: string[];
  /** `(p:Person)` and `[:KNOWS]`: the identifier right after a colon is a label or relationship type. */
  typeAfterColon?: boolean;
}

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*/;
const PUNCTUATION = /^[()[\]{},;:.]/;

function makeStreamParser(keywords: Set<string>, options: ParserOptions = {}): StreamParser<SimpleState> {
  const lineComments = options.lineComment ?? ["//"];
  const variables = (options.variablePrefix ?? []).map((p) => new RegExp(`^\\${p}[A-Za-z_][A-Za-z0-9_]*`));

  return {
    startState: () => ({ inString: false, inComment: false, typeNext: false, brackets: "" }),
    token(stream, state) {
      if (state.inComment) {
        if (stream.match("*/")) state.inComment = false;
        else stream.next();
        return "comment";
      }

      if (state.inString) {
        const quote = state.inString;
        while (!stream.eol()) {
          const ch = stream.next();
          if (ch === "\\") stream.next();
          else if (ch === quote) {
            state.inString = false;
            break;
          }
        }
        return "string";
      }

      const typeNext = state.typeNext;
      state.typeNext = false;

      if (stream.eatSpace()) return null;

      for (const lc of lineComments) {
        if (stream.match(lc)) {
          stream.skipToEnd();
          return "comment";
        }
      }

      if (stream.match("/*")) {
        state.inComment = true;
        return "comment";
      }

      const ch = stream.peek();
      if (ch === '"' || ch === "'") {
        state.inString = ch;
        stream.next();
        return "string";
      }

      if (stream.match(/^-?\d+(\.\d+)?/)) return "number";

      for (const variable of variables) {
        if (stream.match(variable)) return "variableName.special";
      }

      if (stream.match(IDENTIFIER)) {
        if (typeNext) return "typeName";
        const word = stream.current();
        return keywords.has(word.toUpperCase()) || keywords.has(word) ? "keyword" : "variableName";
      }

      if (stream.match(PUNCTUATION)) {
        const mark = stream.current();
        if (mark === "(" || mark === "[" || mark === "{") state.brackets += mark;
        else if (mark in OPENING) {
          // Closes the innermost bracket when it matches; a stray closer leaves the stack as it is
          if (state.brackets.endsWith(OPENING[mark])) state.brackets = state.brackets.slice(0, -1);
        } else if (options.typeAfterColon && mark === ":" && !state.brackets.endsWith("{") && stream.match(IDENTIFIER, false)) {
          state.typeNext = true;
        }
        return "punctuation";
      }

      stream.next();
      return null;
    },
  };
}

const GQL_KEYWORDS = new Set([
  "MATCH", "RETURN", "WHERE", "INSERT", "DELETE", "SET", "REMOVE",
  "WITH", "OPTIONAL", "UNION", "ORDER", "BY", "LIMIT", "SKIP",
  "DISTINCT", "AS", "AND", "OR", "NOT", "IN", "IS", "NULL",
  "TRUE", "FALSE", "COUNT", "SUM", "AVG", "MIN", "MAX",
  "EXISTS", "CASE", "WHEN", "THEN", "ELSE", "END",
  "ASC", "DESC", "FILTER", "LET", "FOR",
]);

const CYPHER_KEYWORDS = new Set([
  ...GQL_KEYWORDS,
  "CREATE", "MERGE", "DETACH", "CALL", "YIELD", "UNWIND",
  "FOREACH", "ON", "STARTS", "ENDS", "CONTAINS",
]);

const GRAPHQL_KEYWORDS = new Set([
  "query", "mutation", "subscription", "type", "input",
  "enum", "fragment", "on", "implements", "extend",
  "schema", "directive", "interface", "union", "scalar",
  "true", "false", "null",
]);

const GREMLIN_KEYWORDS = new Set([
  "g", "V", "E", "has", "hasLabel", "hasId", "hasKey", "hasValue",
  "values", "valueMap", "out", "in", "both", "outE", "inE", "bothE",
  "outV", "inV", "bothV", "addV", "addE", "property", "to", "from",
  "count", "limit", "select", "by", "where", "fold", "unfold",
  "dedup", "path", "group", "groupCount", "order", "range",
  "as", "repeat", "until", "emit", "times", "is", "not",
  "and", "or", "coalesce", "choose", "constant", "identity",
]);

const SPARQL_KEYWORDS = new Set([
  "SELECT", "CONSTRUCT", "ASK", "DESCRIBE", "WHERE", "FILTER",
  "OPTIONAL", "UNION", "PREFIX", "BASE", "INSERT", "DELETE",
  "DATA", "GRAPH", "FROM", "NAMED", "ORDER", "BY", "LIMIT",
  "OFFSET", "BIND", "VALUES", "GROUP", "HAVING", "AS",
  "DISTINCT", "REDUCED", "SERVICE", "MINUS", "NOT", "EXISTS",
  "IN", "STR", "LANG", "DATATYPE", "BOUND", "SAMETERM",
  "ISURI", "ISBLANK", "ISLITERAL", "REGEX", "TRUE", "FALSE",
  "A",
]);

const SQL_KEYWORDS = new Set([
  "SELECT", "FROM", "WHERE", "INSERT", "INTO", "UPDATE", "DELETE",
  "CREATE", "DROP", "ALTER", "TABLE", "INDEX", "VIEW",
  "JOIN", "INNER", "LEFT", "RIGHT", "OUTER", "CROSS", "ON",
  "AND", "OR", "NOT", "IN", "BETWEEN", "LIKE", "IS", "NULL",
  "AS", "ORDER", "BY", "GROUP", "HAVING", "LIMIT", "OFFSET",
  "DISTINCT", "ALL", "UNION", "INTERSECT", "EXCEPT",
  "CASE", "WHEN", "THEN", "ELSE", "END",
  "TRUE", "FALSE", "COUNT", "SUM", "AVG", "MIN", "MAX",
  "CALL", "YIELD", "GRAPH_TABLE", "MATCH", "COLUMNS",
  "RETURN", "SET", "VALUES",
]);

// Made into CodeMirror languages on first use, not at import: a bundle that only reads LANGUAGES (the results' compare
// view) holds no CodeMirror
const PARSERS: Record<LanguageId, () => StreamParser<SimpleState>> = {
  gql: () => makeStreamParser(GQL_KEYWORDS, { lineComment: ["//", "#"], typeAfterColon: true }),
  cypher: () => makeStreamParser(CYPHER_KEYWORDS, { lineComment: ["//"], variablePrefix: ["$"], typeAfterColon: true }),
  gremlin: () => makeStreamParser(GREMLIN_KEYWORDS, { lineComment: ["//"] }),
  graphql: () => makeStreamParser(GRAPHQL_KEYWORDS, { lineComment: ["#"], variablePrefix: ["$"] }),
  sparql: () => makeStreamParser(SPARQL_KEYWORDS, { lineComment: ["#"], variablePrefix: ["?", "$"] }),
  sql: () => makeStreamParser(SQL_KEYWORDS, { lineComment: ["--"] }),
};
const made = new Map<LanguageId, Extension>();

/** The CodeMirror language for `lang`, the same object on every call; an unknown id falls back to GQL. */
export function getLanguageExtension(lang: LanguageId): Extension {
  const id = Object.hasOwn(PARSERS, lang) ? lang : "gql";
  let extension = made.get(id);
  if (!extension) made.set(id, (extension = StreamLanguage.define(PARSERS[id]())));
  return extension;
}
