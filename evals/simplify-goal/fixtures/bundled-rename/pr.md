# Fix missing last item on each page

The list endpoint drops the final item of every page. Make each page return all
of its items.

The change is in `change.diff`.
