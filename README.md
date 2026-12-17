# mongodb-typed

Type-safe MongoDB query and aggregation builder with zero boilerplate and full TypeScript inference.

## Features

- **Zero-config internal connection:** automatically validates and reads `MONGODB_URI` and `MONGODB_DATABASE` from `process.env`.
- **Strict TypeScript inference:** full autocomplete for collection names, dot-notation field paths, operators, and projected/unwound/joined output types.
- **Module augmentation:** decouple your database schemas from the wrapper by extending `MongoModelRegistry` in your own project.
- **Clean, minimal API:** focused strictly on essential aggregation stages, CRUD helpers, and index creation without exposing `db`.
- **ESM & CJS ready:** built with `tsup` and includes full `.d.ts` / `.d.cts` type declarations.

## Installation

```bash
pnpm add mongodb-typed
```

## Environment Variables

When importing `mongo`, `mongodb-typed` automatically validates that both required environment variables are defined and non-empty:

```env
MONGODB_URI=mongodb://localhost:27017
MONGODB_DATABASE=my_database
```

If either variable is missing, an explicit error is thrown immediately on startup:

- `Missing required environment variable: MONGODB_URI`
- `Missing required environment variable: MONGODB_DATABASE`

## Setup: Registering Your Collections

Create a `mongo.d.ts` file at the root of your project to extend `MongoModelRegistry` via TypeScript module augmentation:

```ts
import type { CommentModel } from '@/models/comment'
import type { PostModel } from '@/models/post'
import type { UserModel } from '@/models/user'

declare module 'mongodb-typed' {
  interface MongoModelRegistry {
    comments: CommentModel
    posts: PostModel
    users: UserModel
  }
}
```

Make sure `mongo.d.ts` is included in your `tsconfig.json` if your `"include"` array doesn't already cover root `.d.ts` files:

```json
{
  "include": ["mongo.d.ts", "src/**/*.ts"]
}
```

Once declared, `mongo.from(...)`, `mongo.insertOne(...)`, `mongo.updateOne(...)`, `mongo.createIndexes(...)`, `StrictMatchFilter<T>`, `FieldPath<T>`, and all helper types automatically recognize your collections and their fields.

## Aggregation Builder (`mongo.from`)

Start any aggregation pipeline with `mongo.from('<collection>')`:

### Available Stages

| Method                    | MongoDB Stage | Description                                                                                                     |
| ------------------------- | ------------- | --------------------------------------------------------------------------------------------------------------- |
| `.match(filter)`          | `$match`      | Strictly typed filter with `$eq`, `$ne`, `$gt`, `$gte`, `$lt`, `$lte`, `$in`, `$regex`, `$and`, `$or`, `$expr`. |
| `.sort(sortSpec)`         | `$sort`       | Sort fields by `1` or `-1`.                                                                                     |
| `.limit(count)`           | `$limit`      | Limit the number of returned documents.                                                                         |
| `.skip(count)`            | `$skip`       | Skip a number of documents.                                                                                     |
| `.unwind(path, options?)` | `$unwind`     | Deconstruct an array field (`'$field'`). Automatically narrows the array type to its element type.              |
| `.lookup(options)`        | `$lookup`     | Equality join or correlated sub-pipeline join (`from`, `let`, `pipeline`, `as`).                                |
| `.project(projection)`    | `$project`    | Reshape documents (`1`, `0`, `true`, `false`, or expressions).                                                  |
| `.addFields(fields)`      | `$addFields`  | Add computed fields and merge them into the inferred document type.                                             |
| `.set(fields)`            | `$set`        | Alias for adding/updating computed fields with inferred types.                                                  |
| `.unset(fields)`          | `$unset`      | Remove one or more fields (`'field'` or `['a', 'b.c']`) and omit them from the inferred type.                   |
| `.group(groupSpec)`       | `$group`      | Group documents by `_id` and accumulators (`$sum`, `$avg`, `$min`, `$max`, `$first`, `$last`).                  |

### Execution Methods

- `.toArray(options?)`: returns `Promise<TCurrent[]>`
- `.next(options?)`: returns `Promise<TCurrent null |>`

### Examples

#### Basic query with filtering, sorting, and pagination

```ts
import { mongo } from 'mongodb-typed'

const posts = await mongo
  .from('posts')
  .match({ published: true })
  .sort({ createdAt: -1 })
  .skip(0)
  .limit(10)
  .toArray()
```

#### Equality `$lookup` + `$unwind`

```ts
import { mongo } from 'mongodb-typed'

const postsWithAuthor = await mongo
  .from('posts')
  .match({ published: true })
  .lookup({
    from: 'users',
    localField: 'authorId',
    foreignField: '_id',
    as: 'author',
  })
  .unwind('$author', { preserveNullAndEmptyArrays: true })
  .toArray()
```

#### Sub-pipeline `$lookup` with `let` and `$count`

```ts
import { mongo } from 'mongodb-typed'

const postsWithCommentsCount = await mongo
  .from('posts')
  .lookup({
    from: 'comments',
    let: { postId: '$_id' },
    pipeline: [
      { $match: { $expr: { $eq: ['$postId', '$$postId'] } } },
      { $count: 'count' },
    ],
    as: 'commentsCount',
  })
  .toArray()
```

#### Computed fields with `$set`, `$ifNull`, `$toString`, and `$unset`

```ts
import { mongo } from 'mongodb-typed'

const result = await mongo
  .from('posts')
  .set({
    id: { $toString: '$_id' },
    totalComments: { $ifNull: [{ $first: '$commentsCount.count' }, 0] },
  })
  .unset(['commentsCount'])
  .toArray()
```

## CRUD Operations

All CRUD helpers are strongly typed against your registered collections:

```ts
import { mongo, ObjectId } from 'mongodb-typed'

// Count documents
const total = await mongo.countDocuments('posts', { published: true })

// Insert one
const inserted = await mongo.insertOne('posts', {
  title: 'Hello World',
  published: true,
})

// Insert many
await mongo.insertMany('posts', [
  { title: 'First Post', published: true },
  { title: 'Second Post', published: false },
])

// Update one
await mongo.updateOne(
  'posts',
  { _id: new ObjectId(inserted.insertedId) },
  { $set: { published: false } },
)

// Update many
await mongo.updateMany(
  'posts',
  { published: true },
  { $set: { featured: true } },
)

// Delete one
await mongo.deleteOne('posts', { _id: inserted.insertedId })

// Delete many
await mongo.deleteMany('posts', { published: false })
```

## Indexes

Create indexes on any registered collection with typed field paths (`1` or `-1`) and optional index settings (`name`, `unique`, `sparse`, `expireAfterSeconds`):

```ts
import { mongo } from 'mongodb-typed'

const createdNames = await mongo.createIndexes('users', [
  {
    key: { email: 1 },
    options: { unique: true },
  },
  {
    key: { createdAt: -1 },
    options: { name: 'idx_users_created_at' },
  },
])
```

## Exports

- `mongo`: ready-to-use wrapper instance configured internally via `process.env.MONGODB_URI` and `process.env.MONGODB_DATABASE`.
- `ObjectId`: re-exported from `mongodb`.
- Utility types: `MongoModelRegistry`, `CollectionKey`, `AggregateStageBuilder`, `StrictMatchFilter`, `StrictSort`, `StrictProjection`, `LookupOptions`, `LookupStage`, `FieldPath`, `FieldRef`, `FieldType`, `UnsetInput`, `InsertInput`, `IndexSortDirection`, `StrictIndexKeys`, `StrictIndexOptions`, `StrictIndexDefinition`, `CreateIndexesInput`, and expression types.

## License

MIT
