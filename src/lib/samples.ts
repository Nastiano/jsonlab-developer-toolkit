/** Example text the visitor can load on purpose. Invented for this demo. */
export const SAMPLE_DOC = `{"project":"JSONLab","version":"1.2.0","private":false,"tags":["json","tools","browser"],"maintainers":[{"name":"Ada","email":"ada@example.com","active":true},{"name":"Linus","email":"linus@example.com","active":false}],"stats":{"stars":1280,"downloads":9007199254740993,"ratio":0.75},"license":null}`

export const SAMPLE_SCHEMA = `{
  "type": "object",
  "required": ["project", "version", "maintainers"],
  "properties": {
    "project": { "type": "string" },
    "version": { "type": "string", "pattern": "^\\\\d+\\\\.\\\\d+\\\\.\\\\d+$" },
    "private": { "type": "boolean" },
    "tags": { "type": "array", "items": { "type": "string" }, "maxItems": 5 },
    "maintainers": {
      "type": "array",
      "minItems": 1,
      "items": {
        "type": "object",
        "required": ["name", "email"],
        "properties": { "name": { "type": "string" }, "email": { "type": "string" }, "active": { "type": "boolean" } }
      }
    },
    "stats": { "type": "object", "properties": { "stars": { "type": "integer", "minimum": 0 } } }
  }
}`

export const SAMPLE_LEFT = `{"name":"api","version":"1.0.0","port":8080,"features":["auth","logs"],"db":{"host":"localhost","pool":5}}`
export const SAMPLE_RIGHT = `{
  "db": { "pool": 10, "host": "localhost", "ssl": true },
  "name": "api",
  "version": "1.1.0",
  "port": 8080.0,
  "features": ["auth", "metrics"]
}`
