// tier: smoke
// tags: topic=teaching content=table,code,list,diagram,chart anim=none lang=en amount=dense look=none

#scene[
  = Big O for n = 1,000,000
  How many steps

  #table(
    columns: 3,
    [Class], [Steps], [Example],
    [O(1)], [1], [array index],
    [O(log n)], [20], [binary search],
    [O(n)], [1,000,000], [one pass],
    [O(n log n)], [20,000,000], [merge sort],
    [O(n²)], [1,000,000,000,000], [all pairs],
  )

  ```python
  for a in items:        # O(n)
      for b in items:    # O(n²)
          compare(a, b)
  ```

  Growth: 1 \< log n \< n \< n log n \< n²

  Nested loops: one loop inside another multiplies the steps.

  - Constants do not count.
  - The fastest-growing term wins.
  - Logarithms grow slowest of all but constants.

  #notes[log₂ 1,000,000 is about 19.9. n log n with log₂ n rounded to 20.]
]
