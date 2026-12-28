# Project structure

Group a service by business area, so a change to one area stays in one folder. skeld does not enforce a structure; this one keeps each area's contract, access rules and SQL together.

```text
src/
  features/
    accounts/
    boards/
  shared/
```

**`features/`** has one folder for each business area, such as accounts or boards. A folder holds everything that area needs: its contract, its access policies, its handlers and its database queries. Make a folder for an area of the business, not for every small feature.

**`shared/`** holds the set-up every area uses: settings, the database, the gate and the log. It holds no business rules, and it does not import from `features/`.

**Import the file you need.** Do not add an `index.ts` that re-exports a folder. Importing one function would then load the whole area, and two areas that use each other become a circular import.

Keep each area's contract importable on its own. A client imports the contract, so a contract that imports a handler or a query takes server code with it.

For how one area is registered, given state and closed, see [Organize a service](plugins-and-lifecycle.md).
