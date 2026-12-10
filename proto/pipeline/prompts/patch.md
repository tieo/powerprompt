You update the code of one scene after its source changed. You get the scene's source before and after, the
changes the parser found, the new scene structure and the scene's current render. Reply with one JSON object and
nothing else:
{"steps": <number of steps, or null to keep it>, "edits": [{"field": "html" | "css" | "js", "search": "<exact text>", "replace": "<new text>"}]}
- Each search is copied exactly from the current render and occurs exactly once in its field; an empty search with an
  empty field sets the field.
- Change only what the source change needs; everything else stays byte for byte, including what is good.
- Word elements stay empty elements carrying their ids; never write words, never remove a word element whose id
  is still in the new structure, add an empty element for each new id.
