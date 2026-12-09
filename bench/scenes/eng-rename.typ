// tier: full
// from: E34
// tags: topic=engineering content=code,diagram,list anim=morph-scenes,build,reveal lang=en amount=dense look=hard
// tags: topic=engineering content=code,diagram,list anim=morph-scenes,build,reveal lang=en amount=dense look=hard

#scene(
  look: "dark editor theme but NOT a screenshot of an editor; code left 60 %, a call graph right 40 %; every identifier keeps its exact position when it is the same token in the next scene",
)[
  #state[
    ```python
    def calc(d):
        t = 0
        for i in d:
            if i["status"] == "paid":
                t += i["amount"] * 1.19
        return t
    ```
  ]
  #state(
    look: "call graph builds node by node: report() to calc(), calc() to the loop; nodes are rounded rectangles, edges 1 px",
  )[
    #span(look: "graph node")[report()] #span(look: "graph node")[calc()]
  ]
  #state(
    look: "list appears right under the graph, one line per click is NOT wanted here: all three at once, struck through in red",
  )[
    - one-letter names
    - tax rate as a bare number
    - filter and sum mixed in one loop
  ]
  #notes[Before: a function that sums paid invoices with VAT. Refactorings named after Fowler, Refactoring, 2nd edition 2018: Rename Variable, Extract Function, Replace Magic Literal.]
] <before>

#scene(
  look: "same frame as the scene before; tokens that survive slide to their new place, renamed tokens morph letter by letter from old name to new name, removed lines collapse upwards, new lines grow from zero height; total 900 ms; nothing fades",
)[
  #state[
    ```python
    VAT = 1.19

    def is_paid(invoice):
        return invoice["status"] == "paid"

    def total_with_vat(invoices):
        return sum(i["amount"] * VAT for i in invoices if is_paid(i))
    ```
  ]
  #state(
    look: "the call graph re-forms: total_with_vat() gains a child is_paid(); old node calc() morphs into total_with_vat()",
  )[
    #span(look: "graph node")[report()] #span(look: "graph node")[total_with_vat()] #span(
      look: "graph node",
    )[is_paid()]
  ]
  #state(
    look: "the three struck-through list lines from the scene before turn green and get a check mark, in place",
  )[
    - Rename Variable
    - Replace Magic Literal
    - Extract Function
  ]
  #notes[After: same behaviour, three named refactorings from Fowler's catalogue.]
] <after>
