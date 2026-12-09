// tier: full
// from: E32
// tags: topic=teaching content=code,diagram,list,numbers,headline anim=build,camera,reveal lang=en amount=one-word,normal look=exact

#scene(
  look: "chalkboard green #1F3A2E, chalk white; a row of 16 numbered boxes as the array, 64 px each; a highlight frame hops between boxes, 350 ms ease-out per hop; the camera follows the frame when the row is wider than the screen",
)[
  #state(look: "one number, centred, 200 px")[20]
  #state[
    = Binary search
    Find one name among a million in 20 looks
  ]
  #state(look: "array row builds left to right, 40 ms per box; the target box is outlined dashed")[
    #table(
      columns: 8,
      [3], [8], [15], [21], [34], [42], [57], [70],
    )
    #span(look: "target label")[looking for 42]
  ]
  #state(
    look: "the frame hops: middle, then right half middle, then hit; each discarded half greys out",
  )[
    - look at the middle
    - too small: drop the left half
    - too big: drop the right half
  ]
  #state(look: "code panel slides in from the right, line 5 highlighted")[
    ```python
    def search(a, x):
        lo, hi = 0, len(a) - 1
        while lo <= hi:
            mid = (lo + hi) // 2
            if a[mid] == x: return mid
            if a[mid] < x: lo = mid + 1
            else: hi = mid - 1
        return -1
    ```
  ]
  #state(look: "diagram: a tree of halvings, 1,000,000 at the top, 20 levels, camera pans down it")[
    #span(look: "tree root")[1,000,000]
    #span(look: "tree leaf")[1]
  ]
  #notes[2^20 = 1,048,576, so at most 20 comparisons find an item among a million sorted ones.]
]
