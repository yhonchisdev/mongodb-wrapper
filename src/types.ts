import type { AggregateOptions, Document, ObjectId } from 'mongodb'

export interface MongoModelRegistry {
  [collection: string]: Document
}

export type CollectionKey = Extract<keyof MongoModelRegistry, string>

export type ModelDocument<K extends CollectionKey> = MongoModelRegistry[K]

export type InsertInput<T extends Document> = Omit<T, '_id'> & {
  _id?: ObjectId
}

export type PrimitiveLeaf =
  | number
  | boolean
  | bigint
  | symbol
  | null
  | Date
  | ObjectId

export type LeafValue = string | PrimitiveLeaf

export type FieldPath<T> = {
  [K in Extract<keyof T, string>]: string extends K
    ? string
    : T[K] extends LeafValue
      ? K
      : T[K] extends ReadonlyArray<infer U>
        ? U extends LeafValue
          ? K
          : K | `${K}.${FieldPath<U>}`
        : K | `${K}.${FieldPath<T[K]>}`
}[Extract<keyof T, string>]

export type FieldRef<T> = `$${FieldPath<T>}`

export type FieldType<T, P extends string> = string extends P
  ? string
  : P extends `${infer Head}.${infer Tail}`
    ? Head extends keyof T
      ? T[Head] extends ReadonlyArray<infer U>
        ? FieldType<U, Tail>
        : FieldType<T[Head], Tail>
      : string
    : P extends keyof T
      ? T[P] extends ReadonlyArray<infer U>
        ? U
        : T[P]
      : string

export type ArrayCountRef<T> = {
  [K in Extract<keyof T, string>]: T[K] extends ReadonlyArray<Document>
    ? `$${K}.count`
    : `$${string}.count`
}[Extract<keyof T, string>]

export type ExprRef<T> = FieldRef<T> | ArrayCountRef<T>

export type ResolveRef<T, Ref> = Ref extends `$${infer P}`
  ? P extends FieldPath<T>
    ? FieldType<T, P>
    : P extends `${string}.count`
      ? number
      : string
  : string

export type ElementOfArrayField<T, K extends string> = K extends keyof T
  ? T[K] extends ReadonlyArray<infer U>
    ? U
    : T[K]
  : Document

export type MapVarPaths<TElement, TAs extends string> =
  | `$$${TAs}`
  | `$$${TAs}.${FieldPath<TElement>}`

export type MapToStringExpr<TElement, TAs extends string> = {
  $toString: MapVarPaths<TElement, TAs>
}

export type MapLeafExpr<TElement, TAs extends string> =
  | MapToStringExpr<TElement, TAs>
  | MapVarPaths<TElement, TAs>
  | PrimitiveLeaf

export type MapPatchObject<TElement, TAs extends string> = {
  [K in Extract<keyof TElement, string>]?:
    | MapLeafExpr<TElement, TAs>
    | Record<string, MapLeafExpr<TElement, TAs>>
} & {
  [key: string]:
    | MapLeafExpr<TElement, TAs>
    | Record<string, MapLeafExpr<TElement, TAs>>
}

export type MergeObjectsExpr<TElement, TAs extends string> = {
  $mergeObjects: [`$$${TAs}`, MapPatchObject<TElement, TAs>]
}

export type MapVariant<TElement, TInput extends string, TAs extends string> = {
  input: TInput
  as: TAs
  in:
    | MergeObjectsExpr<TElement, TAs>
    | MapLeafExpr<TElement, TAs>
    | MapPatchObject<TElement, TAs>
}

export type ArrayMapEntries<T> = {
  [K in Extract<keyof T, string>]: {
    $map:
      | MapVariant<ElementOfArrayField<T, K>, `$${K}`, 'photo'>
      | MapVariant<ElementOfArrayField<T, K>, `$${K}`, 'item'>
      | MapVariant<ElementOfArrayField<T, K>, `$${K}`, 'doc'>
  }
}

export type MapExpr<T> = ArrayMapEntries<T>[Extract<keyof T, string>]

export type ToStringExpr<T> = {
  $toString: FieldRef<T>
}

export type SumExpr<T> = {
  $sum: ExprRef<T> | number
}

export type AvgExpr<T> = {
  $avg: ExprRef<T> | number
}

export type MinExpr<T> = {
  $min: ExprRef<T> | PrimitiveLeaf
}

export type MaxExpr<T> = {
  $max: ExprRef<T> | PrimitiveLeaf
}

export type FirstExpr<T> = {
  $first: ExprRef<T> | PrimitiveLeaf
}

export type LastExpr<T> = {
  $last: ExprRef<T> | PrimitiveLeaf
}

export type IfNullTarget<T> =
  | ExprRef<T>
  | FirstExpr<T>
  | LastExpr<T>
  | ToStringExpr<T>
  | PrimitiveLeaf

export type IfNullFallback<T> =
  | ExprRef<T>
  | FirstExpr<T>
  | LastExpr<T>
  | ToStringExpr<T>
  | PrimitiveLeaf

export type IfNullExpr<T> = {
  $ifNull: [IfNullTarget<T>, IfNullFallback<T>]
}

export type OperatorExpr<T> =
  | ToStringExpr<T>
  | SumExpr<T>
  | AvgExpr<T>
  | MinExpr<T>
  | MaxExpr<T>
  | FirstExpr<T>
  | LastExpr<T>
  | IfNullExpr<T>
  | MapExpr<T>

export type StrictScalarOrRef<T> = FieldRef<T> | PrimitiveLeaf

export type StrictNestedLeaf<T> =
  | Exclude<OperatorExpr<T>, ToStringExpr<T>>
  | StrictScalarOrRef<T>

export type StrictNestedDoc<T> = {
  [key: string]:
    | StrictNestedLeaf<T>
    | {
        [nestedKey: string]: StrictNestedLeaf<T>
      }
}

export type FieldExprInput<T> =
  | ToStringExpr<T>
  | Exclude<OperatorExpr<T>, ToStringExpr<T>>
  | StrictScalarOrRef<T>
  | StrictNestedDoc<T>

export type SetObjectInput<TCurrent extends Document, TTarget> = {
  [K in Extract<keyof TTarget, string>]?: TTarget[K] extends ReadonlyArray<
    infer _
  >
    ? FieldExprInput<TCurrent>
    : TTarget[K] extends Document
      ? SetObjectInput<TCurrent, TTarget[K]> | FieldExprInput<TCurrent>
      : FieldExprInput<TCurrent>
} & {
  [key: string]: FieldExprInput<TCurrent>
}

export type ResolveMapInputElement<T, Ref> = Ref extends `$${infer P}`
  ? ElementOfArrayField<T, P>
  : Document

export type InferMapItemValue<TElement, TAs extends string, V> = V extends {
  $toString: string
}
  ? string
  : V extends `$$${TAs}.${infer P}`
    ? P extends FieldPath<TElement>
      ? FieldType<TElement, P>
      : string
    : V extends `$$${TAs}`
      ? TElement
      : V extends FieldRef<TElement>
        ? ResolveRef<TElement, V>
        : V extends PrimitiveLeaf
          ? V
          : V extends Document
            ? {
                [K in keyof V]: InferMapItemValue<TElement, TAs, V[K]>
              }
            : string

export type InferMapResult<T, TInput, TAs extends string, TIn> = TIn extends {
  $mergeObjects: [infer Base, infer Override]
}
  ? Array<
      FlattenDoc<
        (Base extends `$$${TAs}`
          ? ResolveMapInputElement<T, TInput>
          : Base extends Document
            ? InferMapItemValue<ResolveMapInputElement<T, TInput>, TAs, Base>
            : ResolveMapInputElement<T, TInput>) &
          (Override extends Document
            ? InferMapItemValue<
                ResolveMapInputElement<T, TInput>,
                TAs,
                Override
              >
            : Record<string, string>)
      >
    >
  : Array<InferMapItemValue<ResolveMapInputElement<T, TInput>, TAs, TIn>>

export type InferIfNullFallback<T, F> = F extends `$${string}.count`
  ? number
  : F extends FieldRef<T>
    ? ResolveRef<T, F>
    : F extends { $toString: FieldRef<T> }
      ? string
      : F extends { $first: infer FirstRef }
        ? FirstRef extends `$${string}.count`
          ? number
          : ResolveRef<T, FirstRef>
        : F extends { $last: infer LastRef }
          ? LastRef extends `$${string}.count`
            ? number
            : ResolveRef<T, LastRef>
          : F extends PrimitiveLeaf
            ? F
            : number

export type InferNestedExpr<T, O> = {
  [K in keyof O]: InferExprValue<T, O[K]>
}

export type InferExprValue<T, V> = V extends {
  $map: {
    input: infer MInput
    as: infer MAs extends string
    in: infer MIn
  }
}
  ? InferMapResult<T, MInput, MAs, MIn>
  : V extends { $toString: FieldRef<T> }
    ? string
    : V extends FieldRef<T>
      ? ResolveRef<T, V>
      : V extends { $sum: ExprRef<T> | number }
        ? number
        : V extends { $avg: ExprRef<T> | number }
          ? number
          : V extends { $min: infer MinVal }
            ? MinVal extends ExprRef<T>
              ? ResolveRef<T, MinVal>
              : MinVal
            : V extends { $max: infer MaxVal }
              ? MaxVal extends ExprRef<T>
                ? ResolveRef<T, MaxVal>
                : MaxVal
              : V extends { $first: infer FirstVal }
                ? FirstVal extends `$${string}.count`
                  ? number
                  : FirstVal extends ExprRef<T>
                    ? ResolveRef<T, FirstVal>
                    : FirstVal
                : V extends { $last: infer LastVal }
                  ? LastVal extends `$${string}.count`
                    ? number
                    : LastVal extends ExprRef<T>
                      ? ResolveRef<T, LastVal>
                      : LastVal
                  : V extends { $ifNull: [IfNullTarget<T>, infer FallbackVal] }
                    ? InferIfNullFallback<T, FallbackVal>
                    : V extends PrimitiveLeaf
                      ? V
                      : V extends object
                        ? InferNestedExpr<T, V>
                        : string

export type InferredFields<T, F extends Record<string, FieldExprInput<T>>> = {
  [K in keyof F]: InferExprValue<T, F[K]>
}

export type FlattenDoc<T> = {
  [K in keyof T]: T[K]
}

export type MergeFieldValue<Existing, Incoming> = Existing extends LeafValue
  ? Incoming
  : Existing extends ReadonlyArray<infer _>
    ? Incoming
    : Existing extends object
      ? Incoming extends object
        ? FlattenDoc<Omit<Existing, keyof Incoming> & Incoming>
        : Incoming
      : Incoming

export type MergeSetDoc<
  TCurrent extends Document,
  F extends Record<string, FieldExprInput<TCurrent>>,
> = FlattenDoc<
  Omit<TCurrent, keyof F> & {
    [K in keyof F]: K extends keyof TCurrent
      ? MergeFieldValue<TCurrent[K], InferExprValue<TCurrent, F[K]>>
      : InferExprValue<TCurrent, F[K]>
  }
>

export type SortDirection = 1 | -1

export type StrictSort<T> = {
  [P in FieldPath<T>]?: SortDirection
}

export type FieldCondition<V> =
  | V
  | {
      $eq?: V
      $ne?: V
      $gt?: V
      $gte?: V
      $lt?: V
      $lte?: V
      $in?: ReadonlyArray<V>
      $regex?: string | RegExp
      $options?: string
    }

export type StrictMatchFields<T extends Document> = {
  _id?: FieldCondition<ObjectId>
} & {
  [P in FieldPath<T>]?: FieldCondition<FieldType<T, P>>
}

export type StrictMatchFilter<T extends Document> =
  string extends Extract<keyof T, string>
    ? Record<
        string,
        FieldCondition<number> | ObjectId | string | boolean | Date | null
      > & {
        _id?: FieldCondition<ObjectId>
        $and?: ReadonlyArray<StrictMatchFilter<T>>
        $or?: ReadonlyArray<StrictMatchFilter<T>>
        $expr?: ExprCondition<T>
      }
    : StrictMatchFields<T> & {
        $and?: ReadonlyArray<StrictMatchFilter<T>>
        $or?: ReadonlyArray<StrictMatchFilter<T>>
        $expr?: ExprCondition<T>
      }

export type ProjectionFlag = 1 | 0 | true | false

export type StrictProjection<T> = {
  [P in FieldPath<T>]?: ProjectionFlag | FieldExprInput<T> | Document
}

export type LookupLet<TForeign extends Document, TCurrent extends Document> = {
  [P in FieldPath<TForeign>]?: FieldRef<TCurrent>
}

export type LetVarRef<TLet> =
  TLet extends Record<string, FieldRef<Document>>
    ? `$$${Extract<keyof TLet, string>}`
    : `$$${string}`

export type ExprOperand<
  TForeign extends Document,
  TLet = Record<string, FieldRef<Document>>,
> = FieldRef<TForeign> | LetVarRef<TLet> | PrimitiveLeaf

export type ExprPair<
  TForeign extends Document,
  TLet = Record<string, FieldRef<Document>>,
> = [ExprOperand<TForeign, TLet>, ExprOperand<TForeign, TLet>]

export interface ExprCondition<
  TForeign extends Document,
  TLet = Record<string, FieldRef<Document>>,
> {
  $eq?: ExprPair<TForeign, TLet>
  $ne?: ExprPair<TForeign, TLet>
  $gt?: ExprPair<TForeign, TLet>
  $gte?: ExprPair<TForeign, TLet>
  $lt?: ExprPair<TForeign, TLet>
  $lte?: ExprPair<TForeign, TLet>
  $in?: [ExprOperand<TForeign, TLet>, ExprOperand<TForeign, TLet>]
  $and?: ReadonlyArray<ExprCondition<TForeign, TLet>>
  $or?: ReadonlyArray<ExprCondition<TForeign, TLet>>
}

export type MatchFilter<
  TForeign extends Document,
  TLet = Record<string, FieldRef<Document>>,
> = StrictMatchFilter<TForeign> & {
  $expr?: ExprCondition<TForeign, TLet>
}

export type CountFieldName = 'count'

export interface LookupStage<
  TForeign extends Document,
  TLet = Record<string, FieldRef<Document>>,
> {
  $match?: MatchFilter<TForeign, TLet>
  $sort?: StrictSort<TForeign>
  $limit?: number
  $skip?: number
  $project?: StrictProjection<TForeign> &
    Record<string, ProjectionFlag | FieldExprInput<TForeign> | Document>
  $addFields?: Record<string, FieldExprInput<TForeign>>
  $set?: Record<string, FieldExprInput<TForeign>>
  $unset?: UnsetInput<TForeign>
  $count?: CountFieldName
}

export interface LookupEqualityOptions<
  TCurrent extends Document,
  TForeignKey extends CollectionKey,
  TAs extends string,
> {
  from: TForeignKey
  localField: FieldPath<TCurrent>
  foreignField: FieldPath<ModelDocument<NoInfer<TForeignKey>>>
  as: TAs
}

export interface LookupPipelineOptions<
  TCurrent extends Document,
  TForeignKey extends CollectionKey,
  TAs extends string,
  TLet extends LookupLet<ModelDocument<NoInfer<TForeignKey>>, TCurrent> =
    LookupLet<ModelDocument<NoInfer<TForeignKey>>, TCurrent>,
  TPipeline extends ReadonlyArray<
    LookupStage<ModelDocument<NoInfer<TForeignKey>>, TLet>
  > = ReadonlyArray<LookupStage<ModelDocument<NoInfer<TForeignKey>>, TLet>>,
> {
  from: TForeignKey
  let?: TLet
  pipeline: TPipeline
  as: TAs
}

export type LookupOptions<
  TCurrent extends Document,
  TForeignKey extends CollectionKey,
  TAs extends string,
  TLet extends LookupLet<ModelDocument<NoInfer<TForeignKey>>, TCurrent> =
    LookupLet<ModelDocument<NoInfer<TForeignKey>>, TCurrent>,
  TPipeline extends ReadonlyArray<
    LookupStage<ModelDocument<NoInfer<TForeignKey>>, TLet>
  > = ReadonlyArray<LookupStage<ModelDocument<NoInfer<TForeignKey>>, TLet>>,
> =
  | LookupEqualityOptions<TCurrent, TForeignKey, TAs>
  | LookupPipelineOptions<TCurrent, TForeignKey, TAs, TLet, TPipeline>

export type PipelineCountItem<TPipeline> =
  TPipeline extends ReadonlyArray<infer S>
    ? S extends { $count: infer C extends CountFieldName }
      ? { [K in C]: number }
      : string
    : string

export type ResolveLookupItem<TForeignKey extends CollectionKey, TPipeline> =
  PipelineCountItem<TPipeline> extends string
    ? ModelDocument<NoInfer<TForeignKey>>
    : PipelineCountItem<TPipeline>

export type StripLeadingDollar<P extends string> = P extends `$${infer Rest}`
  ? Rest
  : P

export type UnwoundInner<
  T,
  P extends string,
> = P extends `${infer Head}.${infer Tail}`
  ? Head extends keyof T
    ? T[Head] extends ReadonlyArray<infer U>
      ? FlattenDoc<
          Omit<T, Head> &
            Record<Head, U extends Document ? UnwoundInner<U, Tail> : U>
        >
      : T[Head] extends Document
        ? FlattenDoc<Omit<T, Head> & Record<Head, UnwoundInner<T[Head], Tail>>>
        : T
    : T
  : P extends keyof T
    ? T[P] extends ReadonlyArray<infer U>
      ? FlattenDoc<Omit<T, P> & Record<P, U>>
      : T
    : T

export type Unwound<T, P extends string> = UnwoundInner<
  T,
  StripLeadingDollar<P>
>

export type UnsetPath<T> = FieldPath<T>

export type UnsetInput<T> = UnsetPath<T> | ReadonlyArray<UnsetPath<T>>

export type OmitAtPath<
  Obj,
  P extends string,
> = P extends `${infer Head}.${infer Tail}`
  ? Head extends keyof Obj
    ? Obj[Head] extends Array<infer Item>
      ? FlattenDoc<{
          [K in keyof Obj]: K extends Head
            ? Array<OmitAtPath<Item, Tail>>
            : Obj[K]
        }>
      : Obj[Head] extends ReadonlyArray<infer Item>
        ? FlattenDoc<{
            [K in keyof Obj]: K extends Head
              ? ReadonlyArray<OmitAtPath<Item, Tail>>
              : Obj[K]
          }>
        : Obj[Head] extends Document
          ? FlattenDoc<{
              [K in keyof Obj]: K extends Head
                ? OmitAtPath<Obj[Head], Tail>
                : Obj[K]
            }>
          : Obj
    : Obj
  : P extends keyof Obj
    ? FlattenDoc<Omit<Obj, P>>
    : Obj

export type OmitFromArray<Doc, Arr> =
  Arr extends ReadonlyArray<infer Item>
    ? Item extends string
      ? OmitAtPath<Doc, Item>
      : Doc
    : Doc

export type ApplyUnsetDoc<T, U> = FlattenDoc<
  U extends ReadonlyArray<string>
    ? OmitFromArray<T, U>
    : OmitAtPath<T, Extract<U, string>>
>

export type IndexSortDirection = 1 | -1

export type StrictIndexKeys<T> = {
  [P in FieldPath<T>]?: IndexSortDirection
}

export interface StrictIndexOptions {
  name?: string
  unique?: boolean
  sparse?: boolean
  expireAfterSeconds?: number
}

export interface StrictIndexDefinition<T extends Document> {
  key: StrictIndexKeys<T>
  options?: StrictIndexOptions
}

export type CreateIndexesInput<T extends Document> = ReadonlyArray<
  StrictIndexDefinition<T>
>

export interface AggregateStageBuilder<
  TRoot extends Document,
  TCurrent extends Document = TRoot,
> {
  match(
    filter: StrictMatchFilter<TCurrent>,
  ): AggregateStageBuilder<TRoot, TCurrent>
  sort(sortSpec: StrictSort<TCurrent>): AggregateStageBuilder<TRoot, TCurrent>
  limit(count: number): AggregateStageBuilder<TRoot, TCurrent>
  skip(count: number): AggregateStageBuilder<TRoot, TCurrent>
  unwind<TPath extends FieldRef<TCurrent>>(
    path: TPath,
    options?: {
      includeArrayIndex?: string
      preserveNullAndEmptyArrays?: boolean
    },
  ): AggregateStageBuilder<TRoot, Unwound<TCurrent, TPath>>
  lookup<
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
  >
  project<TOut extends Document>(
    projection: StrictProjection<TCurrent> &
      Record<string, ProjectionFlag | FieldExprInput<TCurrent> | Document>,
  ): AggregateStageBuilder<TRoot, TOut>
  addFields<F extends Record<string, FieldExprInput<TCurrent>>>(
    fields: F & SetObjectInput<TCurrent, TCurrent>,
  ): AggregateStageBuilder<TRoot, MergeSetDoc<TCurrent, F>>
  set<F extends Record<string, FieldExprInput<TCurrent>>>(
    fields: F & SetObjectInput<TCurrent, TCurrent>,
  ): AggregateStageBuilder<TRoot, MergeSetDoc<TCurrent, F>>
  unset<TFields extends UnsetInput<TCurrent>>(
    fields: TFields,
  ): AggregateStageBuilder<TRoot, ApplyUnsetDoc<TCurrent, TFields>>
  group<TOut extends Document>(
    groupSpec: {
      _id:
        | string
        | number
        | boolean
        | null
        | FieldRef<TCurrent>
        | Record<string, string | number | boolean | null | FieldRef<TCurrent>>
    } & Record<string, FieldExprInput<TCurrent> | Document>,
  ): AggregateStageBuilder<TRoot, TOut>
  next(options?: AggregateOptions): Promise<TCurrent | null>
  toArray(options?: AggregateOptions): Promise<TCurrent[]>
}
