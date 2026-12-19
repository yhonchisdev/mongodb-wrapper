import { MongoClient } from 'mongodb'
import type {
  AggregateOptions,
  BulkWriteOptions,
  Collection,
  CountDocumentsOptions,
  Db,
  DeleteOptions,
  DeleteResult,
  Document,
  IndexDescription,
  InsertManyResult,
  InsertOneOptions,
  InsertOneResult,
  OptionalUnlessRequiredId,
  UpdateFilter,
  UpdateOptions,
  UpdateResult,
} from 'mongodb'
import type {
  AggregateStageBuilder,
  ApplyUnsetDoc,
  CollectionKey,
  CreateIndexesInput,
  FieldExprInput,
  FlattenDoc,
  InsertInput,
  LookupEqualityOptions,
  LookupLet,
  LookupLetValue,
  LookupOptions,
  LookupPipelineBuilder,
  LookupPipelineBuilderOptions,
  LookupPipelineFn,
  LookupPipelineOptions,
  LookupStage,
  MapElementDoc,
  MapFieldExpr,
  MapInputRef,
  MergeSetDoc,
  ModelDocument,
  ResolveLookupItem,
  SetObjectInput,
  StrictMatchFilter,
  UnsetInput,
  Unwound,
} from './types'
export { ObjectId } from 'mongodb'
export * from './types'

interface MongoClientWrapper {
  from<K extends CollectionKey>(
    key: K,
  ): AggregateStageBuilder<ModelDocument<K>, ModelDocument<K>>
  countDocuments<K extends CollectionKey>(
    key: K,
    filter?: StrictMatchFilter<ModelDocument<K>>,
    options?: CountDocumentsOptions,
  ): Promise<number>
  insertOne<K extends CollectionKey>(
    key: K,
    doc: InsertInput<ModelDocument<K>>,
    options?: InsertOneOptions,
  ): Promise<InsertOneResult<ModelDocument<K>>>
  insertMany<K extends CollectionKey>(
    key: K,
    docs: ReadonlyArray<InsertInput<ModelDocument<K>>>,
    options?: BulkWriteOptions,
  ): Promise<InsertManyResult<ModelDocument<K>>>
  updateOne<K extends CollectionKey>(
    key: K,
    filter: StrictMatchFilter<ModelDocument<K>>,
    update: UpdateFilter<ModelDocument<K>> | ReadonlyArray<Document>,
    options?: UpdateOptions,
  ): Promise<UpdateResult<ModelDocument<K>>>
  updateMany<K extends CollectionKey>(
    key: K,
    filter: StrictMatchFilter<ModelDocument<K>>,
    update: UpdateFilter<ModelDocument<K>> | ReadonlyArray<Document>,
    options?: UpdateOptions,
  ): Promise<UpdateResult<ModelDocument<K>>>
  deleteOne<K extends CollectionKey>(
    key: K,
    filter: StrictMatchFilter<ModelDocument<K>>,
    options?: DeleteOptions,
  ): Promise<DeleteResult>
  deleteMany<K extends CollectionKey>(
    key: K,
    filter: StrictMatchFilter<ModelDocument<K>>,
    options?: DeleteOptions,
  ): Promise<DeleteResult>
  createIndexes<K extends CollectionKey>(
    key: K,
    indexes: CreateIndexesInput<ModelDocument<K>>,
  ): Promise<string[]>
}

const builderStages = new WeakMap<object, ReadonlyArray<Document>>()

const resolveLookupStagePipeline = <TForeign extends Document, TLet>(
  pipeline:
    | ReadonlyArray<Document>
    | LookupPipelineFn<TForeign, TLet, Document>,
): Document[] => {
  if (typeof pipeline === 'function') {
    const initialStages: Document[] = []
    const built = pipeline(
      createLookupPipelineBuilder<TForeign, TLet, TForeign>(initialStages),
    )
    const stages = builderStages.get(built as object) ?? initialStages
    return [...stages]
  }
  return [...pipeline]
}

const createLookupPipelineBuilder = <
  TForeign extends Document,
  TLet = Record<string, LookupLetValue<Document>>,
  TCurrent extends Document = TForeign,
>(
  stages: ReadonlyArray<Document>,
): LookupPipelineBuilder<TForeign, TLet, TCurrent> => {
  const push = <TNext extends Document>(
    stage: Document,
  ): LookupPipelineBuilder<TForeign, TLet, TNext> =>
    createLookupPipelineBuilder<TForeign, TLet, TNext>([...stages, stage])

  const builder: LookupPipelineBuilder<TForeign, TLet, TCurrent> = {
    match: (filter) => push<TCurrent>({ $match: filter }),
    lookup: (options) => {
      if ('pipeline' in options && options.pipeline) {
        const nestedPipeline = resolveLookupStagePipeline<
          Document,
          Record<string, LookupLetValue<Document>>
        >(
          options.pipeline as
            | ReadonlyArray<Document>
            | LookupPipelineFn<
                Document,
                Record<string, LookupLetValue<Document>>,
                Document
              >,
        )
        return push<
          FlattenDoc<
            TCurrent & Record<string, Array<ModelDocument<CollectionKey>>>
          >
        >({
          $lookup: {
            from: String(options.from),
            ...(options.let ? { let: options.let } : {}),
            pipeline: nestedPipeline,
            as: options.as,
          },
        })
      }
      const eqOptions = options as LookupEqualityOptions<
        TCurrent,
        CollectionKey,
        string
      >
      return push<
        FlattenDoc<
          TCurrent & Record<string, Array<ModelDocument<CollectionKey>>>
        >
      >({
        $lookup: {
          from: String(eqOptions.from),
          localField: String(eqOptions.localField),
          foreignField: String(eqOptions.foreignField),
          as: eqOptions.as,
        },
      })
    },
    unwind: (path, options) => {
      const target = `$${String(path).replace(/^\$/, '')}`
      return push({
        $unwind: options ? { path: target, ...options } : target,
      })
    },
    sort: (sortSpec) => push<TCurrent>({ $sort: sortSpec }),
    limit: (count) => push<TCurrent>({ $limit: count }),
    skip: (count) => push<TCurrent>({ $skip: count }),
    project: (projection) => push({ $project: projection }),
    addFields: (fields) => push({ $addFields: fields }),
    set: (fields) => push({ $set: fields }),
    unset: (fields) => push({ $unset: fields }),
    group: (groupSpec) => push({ $group: groupSpec }),
    count: (field) => push({ $count: field }),
  }

  builderStages.set(builder as object, stages)
  return builder
}

const buildStageRunner = <
  TRoot extends Document,
  TCurrent extends Document = TRoot,
>(
  collection: Collection<TRoot>,
  pipeline: ReadonlyArray<Document>,
): AggregateStageBuilder<TRoot, TCurrent> => {
  const pushStage = <TNext extends Document>(
    stage: Document,
  ): AggregateStageBuilder<TRoot, TNext> =>
    buildStageRunner<TRoot, TNext>(collection, [...pipeline, stage])

  function addFields<
    const F extends Record<
      string,
      FieldExprInput<TCurrent> | { $map: Document }
    > = Record<string, FieldExprInput<TCurrent> | { $map: Document }>,
  >(
    fields: F & SetObjectInput<TCurrent, TCurrent, string>,
  ): AggregateStageBuilder<TRoot, MergeSetDoc<TCurrent, F>>
  function addFields<
    TFieldKey extends string,
    TInput extends MapInputRef<TCurrent>,
    TAs extends string,
  >(
    fields: Record<TFieldKey, MapFieldExpr<TCurrent, TInput, TAs>> &
      SetObjectInput<TCurrent, TCurrent, TAs>,
  ): AggregateStageBuilder<
    TRoot,
    FlattenDoc<
      Omit<TCurrent, TFieldKey> &
        Record<TFieldKey, Array<MapElementDoc<TCurrent, TInput>>>
    >
  >
  function addFields<TNext extends Document>(
    fields: Document,
  ): AggregateStageBuilder<TRoot, TNext> {
    return pushStage<TNext>({ $addFields: fields })
  }

  function set<
    const F extends Record<
      string,
      FieldExprInput<TCurrent> | { $map: Document }
    > = Record<string, FieldExprInput<TCurrent> | { $map: Document }>,
  >(
    fields: F & SetObjectInput<TCurrent, TCurrent, string>,
  ): AggregateStageBuilder<TRoot, MergeSetDoc<TCurrent, F>>
  function set<
    TFieldKey extends string,
    TInput extends MapInputRef<TCurrent>,
    TAs extends string,
  >(
    fields: Record<TFieldKey, MapFieldExpr<TCurrent, TInput, TAs>> &
      SetObjectInput<TCurrent, TCurrent, TAs>,
  ): AggregateStageBuilder<
    TRoot,
    FlattenDoc<
      Omit<TCurrent, TFieldKey> &
        Record<TFieldKey, Array<MapElementDoc<TCurrent, TInput>>>
    >
  >
  function set<TNext extends Document>(
    fields: Document,
  ): AggregateStageBuilder<TRoot, TNext> {
    return pushStage<TNext>({ $set: fields })
  }

  function unset<TFields extends UnsetInput<TCurrent>>(
    fields: TFields,
  ): AggregateStageBuilder<TRoot, ApplyUnsetDoc<TCurrent, TFields>> {
    return pushStage<ApplyUnsetDoc<TCurrent, TFields>>({ $unset: fields })
  }

  function lookup<
    TForeignKey extends CollectionKey,
    TAs extends string,
    TOut extends Document,
    TLet extends LookupLet<ModelDocument<NoInfer<TForeignKey>>, TCurrent> =
      LookupLet<ModelDocument<NoInfer<TForeignKey>>, TCurrent>,
  >(
    options: LookupPipelineBuilderOptions<
      TCurrent,
      TForeignKey,
      TAs,
      TLet,
      TOut
    >,
  ): AggregateStageBuilder<
    TRoot,
    FlattenDoc<TCurrent & Record<TAs, Array<TOut>>>
  >
  function lookup<
    TForeignKey extends CollectionKey,
    TAs extends string = string,
    TLet extends LookupLet<ModelDocument<NoInfer<TForeignKey>>, TCurrent> =
      LookupLet<ModelDocument<NoInfer<TForeignKey>>, TCurrent>,
    TPipeline extends ReadonlyArray<
      LookupStage<ModelDocument<NoInfer<TForeignKey>>, TLet>
    > = ReadonlyArray<LookupStage<ModelDocument<NoInfer<TForeignKey>>, TLet>>,
  >(
    options:
      | LookupEqualityOptions<TCurrent, TForeignKey, TAs>
      | LookupPipelineOptions<TCurrent, TForeignKey, TAs, TLet, TPipeline>,
  ): AggregateStageBuilder<
    TRoot,
    FlattenDoc<
      TCurrent & Record<TAs, ResolveLookupItem<TForeignKey, TPipeline>[]>
    >
  >
  function lookup<
    TForeignKey extends CollectionKey,
    TAs extends string = string,
    TLet extends LookupLet<ModelDocument<NoInfer<TForeignKey>>, TCurrent> =
      LookupLet<ModelDocument<NoInfer<TForeignKey>>, TCurrent>,
    TPipeline extends ReadonlyArray<
      LookupStage<ModelDocument<NoInfer<TForeignKey>>, TLet>
    > = ReadonlyArray<LookupStage<ModelDocument<NoInfer<TForeignKey>>, TLet>>,
  >(
    options: LookupOptions<TCurrent, TForeignKey, TAs, TLet, TPipeline>,
  ): AggregateStageBuilder<
    TRoot,
    FlattenDoc<
      TCurrent & Record<TAs, ResolveLookupItem<TForeignKey, TPipeline>[]>
    >
  > {
    if ('pipeline' in options && options.pipeline) {
      return pushStage<
        FlattenDoc<
          TCurrent & Record<TAs, ResolveLookupItem<TForeignKey, TPipeline>[]>
        >
      >({
        $lookup: {
          from: String(options.from),
          ...(options.let ? { let: options.let } : {}),
          pipeline: resolveLookupStagePipeline(
            options.pipeline as
              | ReadonlyArray<Document>
              | LookupPipelineFn<
                  ModelDocument<NoInfer<TForeignKey>>,
                  TLet,
                  Document
                >,
          ),
          as: options.as,
        },
      })
    }
    const eqOptions = options as LookupEqualityOptions<
      TCurrent,
      TForeignKey,
      TAs
    >
    return pushStage<
      FlattenDoc<
        TCurrent & Record<TAs, ResolveLookupItem<TForeignKey, TPipeline>[]>
      >
    >({
      $lookup: {
        from: String(eqOptions.from),
        localField: String(eqOptions.localField),
        foreignField: String(eqOptions.foreignField),
        as: eqOptions.as,
      },
    })
  }

  return {
    match: (filter) => pushStage<TCurrent>({ $match: filter }),
    sort: (sortSpec) => pushStage<TCurrent>({ $sort: sortSpec }),
    limit: (count) => pushStage<TCurrent>({ $limit: count }),
    skip: (count) => pushStage<TCurrent>({ $skip: count }),
    unwind: <TPath extends `$${string}`>(
      path: TPath,
      options?: {
        includeArrayIndex?: string
        preserveNullAndEmptyArrays?: boolean
      },
    ): AggregateStageBuilder<TRoot, Unwound<TCurrent, TPath>> => {
      const target = `$${String(path).replace(/^\$/, '')}`
      return pushStage<Unwound<TCurrent, TPath>>({
        $unwind: options ? { path: target, ...options } : target,
      })
    },
    lookup,
    project: <TOut extends Document>(projection: Document) =>
      pushStage<TOut>({ $project: projection }),
    addFields,
    set,
    unset,
    group: <TOut extends Document>(groupSpec: Document) =>
      pushStage<TOut>({ $group: groupSpec }),
    next: (options?: AggregateOptions) =>
      collection.aggregate<TCurrent>([...pipeline], options).next(),
    toArray: (options?: AggregateOptions) =>
      collection.aggregate<TCurrent>([...pipeline], options).toArray(),
  }
}

const createClientWrapper = (db: Db): MongoClientWrapper => ({
  from: <K extends CollectionKey>(
    key: K,
  ): AggregateStageBuilder<ModelDocument<K>, ModelDocument<K>> => {
    const collection = db.collection<ModelDocument<K>>(String(key))
    return buildStageRunner<ModelDocument<K>, ModelDocument<K>>(collection, [])
  },
  countDocuments: <K extends CollectionKey>(
    key: K,
    filter?: StrictMatchFilter<ModelDocument<K>>,
    options?: CountDocumentsOptions,
  ): Promise<number> => {
    const queryFilter: Document = filter ? (filter as Document) : {}
    return db
      .collection<Document>(String(key))
      .countDocuments(queryFilter, options)
  },
  insertOne: <K extends CollectionKey>(
    key: K,
    doc: InsertInput<ModelDocument<K>>,
    options?: InsertOneOptions,
  ): Promise<InsertOneResult<ModelDocument<K>>> =>
    db
      .collection<ModelDocument<K>>(String(key))
      .insertOne(doc as OptionalUnlessRequiredId<ModelDocument<K>>, options),
  insertMany: <K extends CollectionKey>(
    key: K,
    docs: ReadonlyArray<InsertInput<ModelDocument<K>>>,
    options?: BulkWriteOptions,
  ): Promise<InsertManyResult<ModelDocument<K>>> =>
    db
      .collection<ModelDocument<K>>(String(key))
      .insertMany(
        [...docs] as Array<OptionalUnlessRequiredId<ModelDocument<K>>>,
        options,
      ),
  updateOne: <K extends CollectionKey>(
    key: K,
    filter: StrictMatchFilter<ModelDocument<K>>,
    update: UpdateFilter<ModelDocument<K>> | ReadonlyArray<Document>,
    options?: UpdateOptions,
  ): Promise<UpdateResult<ModelDocument<K>>> =>
    db
      .collection<Document>(String(key))
      .updateOne(
        filter as Document,
        update as UpdateFilter<Document> | ReadonlyArray<Document>,
        options,
      ) as Promise<UpdateResult<ModelDocument<K>>>,
  updateMany: <K extends CollectionKey>(
    key: K,
    filter: StrictMatchFilter<ModelDocument<K>>,
    update: UpdateFilter<ModelDocument<K>> | ReadonlyArray<Document>,
    options?: UpdateOptions,
  ): Promise<UpdateResult<ModelDocument<K>>> =>
    db
      .collection<Document>(String(key))
      .updateMany(
        filter as Document,
        update as UpdateFilter<Document> | ReadonlyArray<Document>,
        options,
      ) as Promise<UpdateResult<ModelDocument<K>>>,
  deleteOne: <K extends CollectionKey>(
    key: K,
    filter: StrictMatchFilter<ModelDocument<K>>,
    options?: DeleteOptions,
  ): Promise<DeleteResult> =>
    db.collection<Document>(String(key)).deleteOne(filter as Document, options),
  deleteMany: <K extends CollectionKey>(
    key: K,
    filter: StrictMatchFilter<ModelDocument<K>>,
    options?: DeleteOptions,
  ): Promise<DeleteResult> =>
    db
      .collection<Document>(String(key))
      .deleteMany(filter as Document, options),
  createIndexes: <K extends CollectionKey>(
    key: K,
    indexes: CreateIndexesInput<ModelDocument<K>>,
  ): Promise<string[]> => {
    const descriptions: IndexDescription[] = indexes.map((idx) =>
      typeof idx.unique === 'boolean'
        ? {
            key: idx.key as Record<string, 1 | -1 | 'text'>,
            unique: idx.unique,
          }
        : {
            key: idx.key as Record<string, 1 | -1 | 'text'>,
          },
    )
    return db.collection<Document>(String(key)).createIndexes(descriptions)
  },
})

const uri = String(process.env.MONGODB_URI)
const dbName = String(process.env.MONGODB_DATABASE)

if (!uri) {
  throw new Error('Missing required environment variable: MONGODB_URI')
}

if (!dbName) {
  throw new Error('Missing required environment variable: MONGODB_DATABASE')
}

const client = new MongoClient(uri)
const db = client.db(dbName)

export const mongo: MongoClientWrapper = createClientWrapper(db)
