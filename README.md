<p align="center"><img src="assets/icon/icon-tile.svg" width="96" alt="powerprompt"></p>

# powerprompt

Presentations written as source. You write the exact words that appear on screen and say in plain language how each
part should look and move; a model designs it, and a fixed player runs it. Changing words never calls a model, and a
changed look regenerates only the part it belongs to.

The source is Typst syntax: words in `[...]`, looks in `look: "..."`, one `#state` per click.

```typst
#scene(look: "left a morphing SVG, right headline and subtitle")[
  #state(look: "smooth gray circle")[= Average \ No spec]
  #state(look: "sharp 8-pointed amber star with glowing tip dots")[= Exact \ 100 % sure]
  #state(look: "irregular rose criss-cross mess")[= Exactly wrong \ Guessed and specified]
]
```

It is meant to ship as a VS Code extension (local and Remote SSH) and as a web app anyone can deploy behind their own
OpenAI-compatible endpoint.

## Status

Being rebuilt from its requirements. Nothing here is usable yet.

- [spec/requirements.md](spec/requirements.md): statements, needs, requirements and the open design questions
- [spec/research.md](spec/research.md): existing tools and building blocks
- [examples/showcase.typ](examples/showcase.typ): the source syntax
- [packages/player](packages/player/): the player that runs generated scenes with the exact words
- [proto/](proto/): measurement prototypes behind the open questions

## License

MIT
