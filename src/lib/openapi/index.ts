import { resolve } from "node:path";
import { createOpenAPI } from "fumadocs-openapi/server";

// Latest docs: the API schema on the wiki's main branch.
export const openapi = createOpenAPI({
  input: [resolve("./public/api.json")],
});

/** OpenAPI server for a past version's schema (versions/api/<id>.json). */
export function versionOpenAPI(id: string) {
  return createOpenAPI({
    input: [resolve(`./versions/api/${id}.json`)],
  });
}
