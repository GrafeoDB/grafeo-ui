import { ensureSyntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { classHighlighter, highlightTree } from "@lezer/highlight";
import { describe, expect, it } from "vitest";
import { getLanguageExtension, LANGUAGES, type LanguageId } from "../../src/index.js";

/** The highlighted spans of `text` in `lang`, as [text, tag classes] pairs (classHighlighter: "tok-keyword" and so on). */
function tokens(lang: LanguageId, text: string): [string, string][] {
  const state = EditorState.create({ doc: text, extensions: [getLanguageExtension(lang)] });
  const tree = ensureSyntaxTree(state, state.doc.length, 5000);
  if (!tree) throw new Error("no syntax tree");
  const out: [string, string][] = [];
  highlightTree(tree, classHighlighter, (from, to, classes) => out.push([text.slice(from, to), classes]));
  return out;
}

function tokenOf(lang: LanguageId, text: string, word: string): string | undefined {
  return tokens(lang, text).find(([t]) => t === word)?.[1];
}

describe("LANGUAGES", () => {
  it("lists the six languages with their names", () => {
    expect(LANGUAGES).toEqual([
      { id: "gql", name: "GQL" },
      { id: "cypher", name: "Cypher" },
      { id: "gremlin", name: "Gremlin" },
      { id: "graphql", name: "GraphQL" },
      { id: "sparql", name: "SPARQL" },
      { id: "sql", name: "SQL/PGQ" },
    ]);
  });
});

describe("language modes", () => {
  const keywordCases: [LanguageId, string, string][] = [
    ["gql", "MATCH (n) RETURN n", "MATCH"],
    ["cypher", "MERGE (n:Person)", "MERGE"],
    ["gremlin", "g.V().hasLabel('person')", "hasLabel"],
    ["graphql", "query { person { name } }", "query"],
    ["sparql", "SELECT ?s WHERE { ?s ?p ?o }", "SELECT"],
    ["sql", "SELECT * FROM GRAPH_TABLE (g MATCH (a))", "GRAPH_TABLE"],
  ];
  for (const [lang, text, word] of keywordCases) {
    it(`${lang}: keywords are keyword tokens`, () => {
      expect(tokenOf(lang, text, word)).toBe("tok-keyword");
    });
  }

  for (const lang of ["gql", "cypher"] as const) {
    it(`${lang}: an identifier after a colon is a type`, () => {
      const text = "MATCH (p:Person)-[:KNOWS]->(f) RETURN p";
      expect(tokenOf(lang, text, "Person")).toBe("tok-typeName");
      expect(tokenOf(lang, text, "KNOWS")).toBe("tok-typeName");
      // The variable before the colon stays a variable
      expect(tokenOf(lang, text, "p")).toBe("tok-variableName");
    });

    it(`${lang}: a value after "key: " in a property map is not a type`, () => {
      expect(tokenOf(lang, "MATCH (p {name: other})", "other")).toBe("tok-variableName");
    });

    it(`${lang}: a compact "key:value" in a property map is not a type, a label after the map is`, () => {
      const text = "MATCH (p:Person {name:other, boss:{id:x}})-[:KNOWS {since:year}]->(f:Firm)";
      expect(tokenOf(lang, text, "other")).toBe("tok-variableName");
      expect(tokenOf(lang, text, "x")).toBe("tok-variableName");
      expect(tokenOf(lang, text, "year")).toBe("tok-variableName");
      expect(tokenOf(lang, text, "Person")).toBe("tok-typeName");
      expect(tokenOf(lang, text, "KNOWS")).toBe("tok-typeName");
      expect(tokenOf(lang, text, "Firm")).toBe("tok-typeName");
    });

    it(`${lang}: a label inside a braced subquery is still a type`, () => {
      expect(tokenOf(lang, "CALL { MATCH (n:Person) RETURN n }", "Person")).toBe("tok-typeName");
    });
  }

  it("strings keep their tokens", () => {
    expect(tokenOf("gql", "RETURN 'Richard Hendricks'", "'Richard Hendricks'")).toBe("tok-string");
    expect(tokenOf("cypher", 'RETURN "Gilfoyle"', '"Gilfoyle"')).toBe("tok-string");
  });

  it("numbers keep their tokens", () => {
    expect(tokenOf("gql", "RETURN n LIMIT 50", "50")).toBe("tok-number");
    expect(tokenOf("sql", "SELECT 3.5", "3.5")).toBe("tok-number");
  });

  it("comments keep their tokens", () => {
    expect(tokenOf("gql", "MATCH (n) // all nodes", "// all nodes")).toBe("tok-comment");
    expect(tokenOf("sql", "SELECT 1 -- one", "-- one")).toBe("tok-comment");
    expect(tokenOf("sparql", "# prefixes", "# prefixes")).toBe("tok-comment");
  });

  it("brackets and separators are punctuation", () => {
    // The highlighter merges neighbouring spans of one class, so each sign stands between other tokens
    expect(tokenOf("gql", "MATCH (p:Person)", "(")).toBe("tok-punctuation");
    expect(tokenOf("gql", "MATCH (p:Person)", ":")).toBe("tok-punctuation");
    expect(tokenOf("gql", "RETURN a, b", ",")).toBe("tok-punctuation");
  });

  it("an unknown id falls back to gql", () => {
    expect(getLanguageExtension("nope" as LanguageId)).toBe(getLanguageExtension("gql"));
  });
});
