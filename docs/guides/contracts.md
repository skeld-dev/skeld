# Design a contract

A contract is the public shape of a service: named routes, accepted request parts, and responses by status. Keep it separate from database connections, handlers, and server startup so clients can import it without importing the server.

The [task service contract](../../examples/service/contract.ts) is a complete example. It declares `create` and `get`; the [plugin](../../examples/service/tasks.ts) implements them.

## Bound data where it enters

Choose limits from the operation's needs. A task title is 1–120 UTF-16 code units, so its schema is `t.string({ minLength: 1, maxLength: 120 })`. A required field can still contain an empty string unless you set a minimum.

| Shape      | Required upper bound | What the bound counts                                        |
| ---------- | -------------------- | ------------------------------------------------------------ |
| `t.string` | `maxLength`          | UTF-16 code units, as in JavaScript's `value.length`         |
| `t.array`  | `maxItems`           | Array elements                                               |
| `t.record` | `maxProperties`      | Properties; key and value schemas have their own constraints |

Each also accepts `unbounded: '<reason>'` instead of an upper bound. The reason makes an exception explicit; it does not impose a replacement limit. A request body still has a byte cap, but that cap does not bound retained application state or the cost of your database query.

skeld derives a body byte limit from bounded schemas and applies the smaller of that limit and the configured `bodyLimit`. An `open` or `unbounded` node removes the derived limit for that body; the configured cap remains. This is why a small route can return 413 before it reaches the server's default 1 MiB cap. See the [exact sizing rules](../../docs/reference/core.md#bounds-and-their-opt-outs).

## Decide what extra fields mean

Objects are closed by default. An undeclared key in a JSON request body is a 400 validation failure, including inside nested objects. Use this to catch misspelled fields and prevent callers from adding inputs that an operation never intended to accept.

An object declared with `{ open: '<reason>' }` accepts undeclared keys and drops them before the handler receives the value. It does not hand the handler an arbitrary property bag. Query and header roots already ignore undeclared names, so unrelated HTTP headers do not make every request fail.

## Make fields optional, not the body

A route that declares a body requires one: a request without it is refused with 400 `VALIDATION` and the detail `/body` `is required`. To let a caller leave fields out, wrap those properties in `t.optional` inside the object, or derive the object with `t.partial`. `t.optional` around the whole body would not make the body optional, so `defineContract` refuses it with a `TypeError`.

## Choose response fields explicitly

Prefer a response allowlist derived with `t.pick`. This keeps a field added to an internal model from becoming public merely because it was not in yesterday's omit list.

```ts
import * as t from '@skeld/core/schema';

export const Account = t.object({
  id: t.string({ maxLength: 36 }),
  displayName: t.string({ maxLength: 80 }),
  email: t.string({ maxLength: 254, sensitivity: 'personal' }),
  apiKey: t.string({ maxLength: 128, sensitivity: 'secret' }),
});

export const PublicAccount = t.pick(Account, ['id', 'displayName']);
export const UpdateAccount = t.partial(t.pick(Account, ['displayName']), { minProperties: 1 });
```

`UpdateAccount` accepts a display-name update and refuses an empty object. Composition preserves field bounds and sensitivity. Whether the current caller may update that account is still an authorization decision in your application.

For an ordinary object response, the serializer writes declared fields and omits undeclared ones. A declared field with an invalid value becomes a fixed 500 response, rather than being sent unchecked.

**Union responses need a deliberate projection.** A union must match a member before serialization. Its closed object members reject extra fields, so returning a database row with undeclared properties can produce a response mismatch instead of dropping those properties. Return the fields of the intended member explicitly. See [union responses](../../docs/reference/core.md#union-responses).

## Declare expected outcomes

The task service declares creation as HTTP 201 and a full store as HTTP 409. Both are useful outcomes a client should handle. Its read operation declares HTTP 200 and HTTP 404 for a missing task. They do not need exceptions to express ordinary control flow.

Use `errorBodySchema` when an application outcome uses the standard `{ status, code, message, details? }` error shape. A route may instead declare a different body for its own error status, as the [logging example](../../examples/logging/contract.ts) does for HTTP 422.

Declaring those outcomes does not eliminate framework refusals: malformed input, oversized bodies, or a timeout can still produce other statuses. The client represents undeclared response bodies as `unknown`.

## Treat a contract change as an API change

The server and a browser may run different releases. Sharing a source file during development does not update an already deployed client. Tightening an input bound can reject existing callers; adding a required response field can make a newer client reject an older server.

The typed client drops response fields its contract does not declare, so a server can add one without breaking clients that run 0.4.8 or later. Clients on an earlier version reject it until they are updated. The response must still fit the client's [byte limit](client-and-errors.md). A new enum value, or a required field that is removed or changes type, still makes an older client reject the response. Unions are stricter. When more than one member can hold an object or an array, a new field inside the union makes an older client reject the response, because dropping it could make one member look like another. A nullable object, `t.union([User, t.null()])`, has only one such member, so new fields in it are dropped as usual. Avoid an `open` object inside a union with several such members: the client then matches the whole response exactly as declared, so a new field elsewhere can reject it too.

Plan compatible deployment order or version the operation when necessary. Keep example requests and the corresponding client behavior in the same review as the contract change.

**Next:** [call a service and handle errors](client-and-errors.md). Reference: [schema](../api/core/schema.md) and [contract](../api/core/contract.md).
