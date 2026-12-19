import type { AggregateOptions, Document, ObjectId } from 'mongodb'

export interface MongoModelRegistry {}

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

type LeafValue = string | PrimitiveLeaf

type IsOpaqueLeaf<V> = [V] extends [LeafValue]
  ? true
  : V extends ObjectId
    ? true
    : false

export type FlattenDoc<T> = {
  -readonly [K in keyof T]: T[K]
}

export type FieldPath<T> = {
  [K in Extract<keyof T, string>]: string extends K
    ? string
    : IsOpaqueLeaf<T[K]> extends true
      ? K
      : T[K] extends ReadonlyArray<infer U>
        ? IsOpaqueLeaf<U> extends true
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

export type ArrayFieldKey<T> = {
  [K in Extract<keyof T, string>]: T[K] extends ReadonlyArray<infer _>
    ? K
    : PrimitiveLeaf
}[Extract<keyof T, string>]

export type ArrayFieldRef<T> = `$${Extract<ArrayFieldKey<T>, string>}`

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

export type ArrayElemAtExpr<T> = {
  $arrayElemAt: [FieldRef<T>, number]
}

export type IndexOfArrayArgs<T> =
  | [ReadonlyArray<LeafValue> | ArrayFieldRef<T>, FieldRef<T>]
  | [ReadonlyArray<LeafValue> | ArrayFieldRef<T>, FieldRef<T>, number]
  | [ReadonlyArray<LeafValue> | ArrayFieldRef<T>, FieldRef<T>, number, number]

export type IndexOfArrayExpr<T> = {
  $indexOfArray: IndexOfArrayArgs<T>
}

export type StrictScalarOrRef<T> = FieldRef<T> | PrimitiveLeaf

export type IfNullFallbackDoc<T> = {
  [key: string]:
    | StrictScalarOrRef<T>
    | ExprRef<T>
    | Exclude<OperatorExpr<T>, ToStringExpr<T>>
}

export type StrictElemFallback<T, Elem> = Elem extends object
  ? {
      [K in Extract<keyof Elem, string>]?:
        | Elem[K]
        | FieldRef<T>
        | Exclude<OperatorExpr<T>, ToStringExpr<T>>
    }
  : IfNullFallbackDoc<T>

export type IfNullTarget<T> =
  | ExprRef<T>
  | ArrayElemAtExpr<T>
  | FirstExpr<T>
  | LastExpr<T>
  | ToStringExpr<T>
  | PrimitiveLeaf

type RawPathFieldType<
  T,
  P extends string,
> = P extends `${infer Head}.${infer Tail}`
  ? Head extends keyof T
    ? T[Head] extends ReadonlyArray<infer U>
      ? RawPathFieldType<U, Tail>
      : RawPathFieldType<T[Head], Tail>
    : Document
  : P extends keyof T
    ? T[P]
    : Document

export type EmptyArrayFallbackForTarget<T, Target> = Target extends {
  $arrayElemAt: [infer ArrRef, number]
}
  ? ArrRef extends `$${infer P}`
    ? RawPathFieldType<T, P> extends ReadonlyArray<infer Item>
      ? Item extends ReadonlyArray<infer Inner>
        ? Array<Inner>
        : Array<Item>
      : Array<InferArrayElemAt<T, ArrRef>>
    : Array<InferArrayElemAt<T, ArrRef>>
  : Target extends FieldRef<T>
    ? ResolveRef<T, Target> extends ReadonlyArray<infer Item>
      ? Array<Item>
      : Array<ResolveRef<T, Target>>
    : Array<Document>

export type IfNullFallback<T, Target = IfNullTarget<T>> =
  Target extends ArrayElemAtExpr<T>
    ?
        | StrictElemFallback<T, InferArrayElemAt<T, Target['$arrayElemAt'][0]>>
        | ExprRef<T>
        | ArrayElemAtExpr<T>
        | FirstExpr<T>
        | LastExpr<T>
        | ToStringExpr<T>
        | PrimitiveLeaf
        | ReadonlyArray<PrimitiveLeaf | FieldRef<T>>
    :
        | ExprRef<T>
        | ArrayElemAtExpr<T>
        | FirstExpr<T>
        | LastExpr<T>
        | ToStringExpr<T>
        | IfNullFallbackDoc<T>
        | PrimitiveLeaf

export type IfNullExpr<T> = {
  $ifNull:
    | [ArrayElemAtExpr<T>, IfNullFallback<T, ArrayElemAtExpr<T>>]
    | [Exclude<IfNullTarget<T>, ArrayElemAtExpr<T>>, IfNullFallback<T>]
}

export type OperatorExpr<T> =
  | ToStringExpr<T>
  | SumExpr<T>
  | AvgExpr<T>
  | MinExpr<T>
  | MaxExpr<T>
  | FirstExpr<T>
  | LastExpr<T>
  | ArrayElemAtExpr<T>
  | IndexOfArrayExpr<T>
  | IfNullExpr<T>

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

export type MapInputRef<T extends Document> = ArrayFieldRef<T>

export type MapElementDoc<
  T extends Document,
  TInput extends string,
> = TInput extends `$${infer P}` ? ElementOfArrayField<T, P> : Document

export type ResolveMapInputElement<T, Ref> = Ref extends `$${infer P}`
  ? ElementOfArrayField<T, P>
  : Document

export type MapElementPath<TElement> =
  IsOpaqueLeaf<TElement> extends true
    ? string
    : {
        [K in Extract<keyof TElement, string>]: string extends K
          ? string
          : IsOpaqueLeaf<TElement[K]> extends true
            ? K
            : TElement[K] extends ReadonlyArray<infer U>
              ? IsOpaqueLeaf<U> extends true
                ? K
                : K | `${K}.${MapElementPath<U>}`
              : K | `${K}.${MapElementPath<TElement[K]>}`
      }[Extract<keyof TElement, string>]

export type MapRootVarRef<TAs extends string> = `$$${TAs}` | '$$this'

export type MapPropVarRef<TElement, TAs extends string> =
  IsOpaqueLeaf<TElement> extends true
    ? `$$${TAs}.${string}` | `$$this.${string}`
    :
        | `$$${TAs}.${MapElementPath<TElement>}`
        | `$$this.${MapElementPath<TElement>}`

export type MapVarRefFor<TElement, TAs extends string> =
  | MapRootVarRef<TAs>
  | MapPropVarRef<TElement, TAs>

export type MapVarRef<TElement, TAs extends string> = MapVarRefFor<
  TElement,
  TAs
>

export type MapToStringFor<TElement, TAs extends string> = {
  $toString: MapPropVarRef<TElement, TAs>
}

export type MapToStringExpr<TElement, TAs extends string> = MapToStringFor<
  TElement,
  TAs
>

export type MapLeafExpr<TElement, TAs extends string> =
  | MapToStringFor<TElement, TAs>
  | MapPropVarRef<TElement, TAs>
  | PrimitiveLeaf

export type MapOverrideFor<TElement, TAs extends string> = {
  [K in Extract<keyof TElement, string>]?: MapLeafExpr<TElement, TAs>
} & {
  [key: string]: MapLeafExpr<TElement, TAs>
}

export type MapOverrideDoc<TElement, TAs extends string> = {
  [K in Extract<keyof TElement, string>]?:
    | MapLeafExpr<TElement, TAs>
    | Record<string, MapLeafExpr<TElement, TAs>>
} & {
  [key: string]:
    | MapLeafExpr<TElement, TAs>
    | Record<string, MapLeafExpr<TElement, TAs>>
}

export type MapMergeObjectsFor<TElement, TAs extends string> = {
  $mergeObjects: [MapRootVarRef<TAs>, MapOverrideFor<TElement, TAs>]
}

export type MapMergeObjectsExpr<
  TElement,
  TAs extends string,
> = MapMergeObjectsFor<TElement, TAs>

export type MapInExpr<TElement, TAs extends string> =
  | MapMergeObjectsFor<TElement, TAs>
  | MapLeafExpr<TElement, TAs>
  | MapOverrideDoc<TElement, TAs>

export interface TypedMapSpec<
  T extends Document,
  TInput extends MapInputRef<T>,
  TAs extends string,
> {
  input: TInput
  as: TAs
  in:
    | MapMergeObjectsFor<MapElementDoc<T, TInput>, TAs>
    | MapToStringFor<MapElementDoc<T, TInput>, TAs>
    | MapPropVarRef<MapElementDoc<T, TInput>, TAs>
}

export type MapFieldExpr<
  T extends Document,
  TInput extends MapInputRef<T>,
  TAs extends string,
> = {
  $map: TypedMapSpec<T, TInput, TAs>
}

export interface MapSpec<
  T extends Document,
  TInput extends ArrayFieldRef<T> = ArrayFieldRef<T>,
  TAs extends string = string,
> {
  input: TInput
  as?: TAs & string
  in: MapInExpr<
    ResolveMapInputElement<T, NoInfer<TInput>>,
    NoInfer<TAs> extends '' ? 'this' : NoInfer<TAs>
  >
}

export interface MapExpr<
  T extends Document = Document,
  TAs extends string = string,
> {
  $map: MapSpec<T, ArrayFieldRef<T>, TAs>
}

export type ContextualMapExpr<
  T extends Document,
  TInput extends ArrayFieldRef<T>,
  TAs extends string,
> = {
  $map: {
    input: TInput
    as?: TAs
    in: MapInExpr<ResolveMapInputElement<T, TInput>, TAs>
  }
}

export type LookupMapSpec<
  T extends Document,
  TInput extends ArrayFieldRef<T> = ArrayFieldRef<T>,
  TAs extends string = 'this',
> = {
  input: TInput
  as?: TAs
  in:
    | MapInExpr<ResolveMapInputElement<T, NoInfer<TInput>>, 'this'>
    | MapInExpr<ResolveMapInputElement<T, NoInfer<TInput>>, NoInfer<TAs>>
}

export type LookupMapExpr<T extends Document> = {
  $map: LookupMapSpec<T>
}

export type FieldExprInput<T, TAs extends string = string> =
  | ToStringExpr<T>
  | Exclude<OperatorExpr<T>, ToStringExpr<T>>
  | StrictScalarOrRef<T>
  | StrictNestedDoc<T>
  | (T extends Document ? MapExpr<T, TAs> : Document)

export type SetObjectInput<
  TCurrent extends Document,
  TTarget,
  TAs extends string = string,
> = {
  [K in Extract<keyof TTarget, string>]?: TTarget[K] extends ReadonlyArray<
    infer _
  >
    ? K extends Extract<ArrayFieldKey<TCurrent>, string>
      ? FieldExprInput<TCurrent, TAs> | MapFieldExpr<TCurrent, `$${K}`, TAs>
      : FieldExprInput<TCurrent, TAs>
    : TTarget[K] extends Document
      ?
          | SetObjectInput<TCurrent, TTarget[K], TAs>
          | FieldExprInput<TCurrent, TAs>
      : FieldExprInput<TCurrent, TAs>
}

export type MapAsOf<F> = {
  [K in keyof F]: F[K] extends { $map: { as: infer TAs extends string } }
    ? TAs
    : 'this'
}[keyof F]

type MapVarPrefix<TAs> = TAs extends string ? TAs : 'this'

export type ValidateMapOverride<
  TAs extends string,
  Override,
> = Override extends Document
  ? {
      [K in keyof Override]: Override[K] extends { $toString: infer S }
        ? {
            $toString: S extends
              | `$$${MapVarPrefix<TAs>}.${string}`
              | `$$this.${string}`
              ? S
              : `$$this.${string}`
          }
        : Override[K] extends string
          ? Override[K] extends
              | `$$${MapVarPrefix<TAs>}`
              | `$$${MapVarPrefix<TAs>}.${string}`
              | '$$this'
              | `$$this.${string}`
            ? Override[K]
            : `$$this.${string}`
          : Override[K]
    }
  : Override

export type ValidateMapIn<TAs extends string, TIn> = TIn extends {
  $mergeObjects: [infer Base, infer Override]
}
  ? {
      $mergeObjects: [
        Base extends `$$${MapVarPrefix<TAs>}` | '$$this' ? Base : '$$this',
        ValidateMapOverride<TAs, Override>,
      ]
    }
  : TIn extends { $toString: infer S }
    ? {
        $toString: S extends
          | `$$${MapVarPrefix<TAs>}.${string}`
          | `$$this.${string}`
          ? S
          : `$$this.${string}`
      }
    : TIn extends string
      ? TIn extends
          | `$$${MapVarPrefix<TAs>}`
          | `$$${MapVarPrefix<TAs>}.${string}`
          | '$$this'
          | `$$this.${string}`
        ? TIn
        : '$$this'
      : TIn

export type ValidateSetFields<F> = {
  [K in keyof F]: F[K] extends {
    $map: {
      input: infer TInput
      as?: infer TAs extends string
      in: infer TIn
    }
  }
    ? {
        $map: {
          input: TInput
          as?: TAs
          in: ValidateMapIn<MapVarPrefix<TAs>, TIn>
        }
      }
    : F[K]
}

export type InferMapItemValue<TElement, TAs extends string, V> = V extends {
  $toString: string
}
  ? string
  : V extends `$$this.${infer P}`
    ? P extends MapElementPath<TElement>
      ? FieldType<TElement, P>
      : string
    : V extends '$$this'
      ? TElement
      : V extends `$$${TAs}.${infer P}`
        ? P extends MapElementPath<TElement>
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
        (Base extends `$$${TAs}` | '$$this'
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

export type InferArrayElemAt<T, ArrRef> = ArrRef extends `$${infer P}`
  ? P extends keyof T
    ? T[P] extends ReadonlyArray<infer U>
      ? U
      : string
    : FieldType<T, P>
  : string

export type InferIfNullFallback<T, F> = F extends `$${string}.count`
  ? number
  : F extends FieldRef<T>
    ? ResolveRef<T, F>
    : F extends { $arrayElemAt: [infer ArrRef, number] }
      ? InferArrayElemAt<T, ArrRef>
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
              : F extends object
                ? InferNestedExpr<T, F>
                : number

export type InferNestedExpr<T, O> = {
  [K in keyof O]: InferExprValue<T, O[K]>
}

export type InferExprValue<T, V> = V extends {
  $map: {
    input: infer MInput
    as?: infer MAs extends string
    in: infer MIn
  }
}
  ? InferMapResult<T, MInput, MapVarPrefix<MAs>, MIn>
  : V extends { $arrayElemAt: [infer ArrRef, number] }
    ? InferArrayElemAt<T, ArrRef>
    : V extends { $toString: string }
      ? string
      : V extends FieldRef<T>
        ? ResolveRef<T, V>
        : V extends { $sum: ExprRef<T> | number }
          ? number
          : V extends { $avg: ExprRef<T> | number }
            ? number
            : V extends { $indexOfArray: IndexOfArrayArgs<T> }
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
                      : V extends {
                            $ifNull: [infer TTarget, infer FallbackVal]
                          }
                        ? [FallbackVal] extends [readonly []]
                          ? EmptyArrayFallbackForTarget<T, TTarget>
                          : InferIfNullFallback<T, FallbackVal>
                        : V extends PrimitiveLeaf
                          ? V
                          : V extends object
                            ? InferNestedExpr<T, V>
                            : string

export type InferredFields<T, F extends Record<string, FieldExprInput<T>>> = {
  [K in keyof F]: InferExprValue<T, F[K]>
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
  F extends Record<string, Document | string | PrimitiveLeaf>,
> = FlattenDoc<
  Omit<TCurrent, keyof F> & {
    -readonly [K in keyof F]: K extends keyof TCurrent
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

export type LookupLetValue<TCurrent extends Document> =
  | FieldRef<TCurrent>
  | LookupMapExpr<TCurrent>

export type LookupLet<TForeign extends Document, TCurrent extends Document> = {
  [P in FieldPath<TForeign>]?: LookupLetValue<TCurrent>
}

export type LetVarRef<TLet> =
  TLet extends Record<string, LookupLetValue<Document>>
    ? `$$${Extract<keyof TLet, string>}`
    : `$$${string}`

export type LookupArrayElemAtExpr<TForeign extends Document> = {
  $arrayElemAt: [ArrayFieldRef<TForeign> | FieldRef<TForeign>, number]
}

export type ExprOperand<
  TForeign extends Document,
  TLet = Record<string, LookupLetValue<Document>>,
> =
  | FieldRef<TForeign>
  | LetVarRef<TLet>
  | LookupArrayElemAtExpr<TForeign>
  | PrimitiveLeaf

export type ExprPair<
  TForeign extends Document,
  TLet = Record<string, LookupLetValue<Document>>,
> = [ExprOperand<TForeign, TLet>, ExprOperand<TForeign, TLet>]

export interface ExprCondition<
  TForeign extends Document,
  TLet = Record<string, LookupLetValue<Document>>,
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
  TLet = Record<string, LookupLetValue<Document>>,
> = StrictMatchFilter<TForeign> & {
  $expr?: ExprCondition<TForeign, TLet>
}

export type CountFieldName = 'count'

export type LookupGroupAccumulator<TForeign extends Document> =
  | SumExpr<TForeign>
  | AvgExpr<TForeign>
  | MinExpr<TForeign>
  | MaxExpr<TForeign>
  | FirstExpr<TForeign>
  | LastExpr<TForeign>

export type LookupGroupId<
  TForeign extends Document,
  TLet = Record<string, LookupLetValue<Document>>,
> =
  | number
  | boolean
  | null
  | FieldRef<TForeign>
  | LetVarRef<TLet>
  | Record<
      string,
      number | boolean | null | FieldRef<TForeign> | LetVarRef<TLet>
    >

export type LookupGroupSpec<
  TForeign extends Document,
  TLet = Record<string, LookupLetValue<Document>>,
> = {
  _id: LookupGroupId<TForeign, TLet>
} & {
  [key: string]:
    | LookupGroupAccumulator<TForeign>
    | LookupGroupId<TForeign, TLet>
}

export type UnsetPath<T> = FieldPath<T>

export type UnsetInput<T> = UnsetPath<T> | ReadonlyArray<UnsetPath<T>>

export interface LookupStage<
  TForeign extends Document,
  TLet = Record<string, LookupLetValue<Document>>,
> {
  $match?: MatchFilter<TForeign, TLet>
  $group?: LookupGroupSpec<TForeign, TLet>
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

export type InferProjectedDoc<TCurrent extends Document, P> = {
  [K in keyof P as P[K] extends 0 | false ? never : K]: P[K] extends 1 | true
    ? K extends keyof TCurrent
      ? TCurrent[K]
      : Document
    : P[K] extends ReadonlyArray<infer Ref>
      ? Ref extends `$${infer Path}`
        ? Array<FieldType<TCurrent, Path>>
        : Document
      : InferExprValue<TCurrent, P[K]>
}

export interface LookupPipelineBuilder<
  TForeign extends Document,
  TLet = Record<string, LookupLetValue<Document>>,
  TCurrent extends Document = TForeign,
> {
  match(
    filter: MatchFilter<TCurrent, TLet>,
  ): LookupPipelineBuilder<TForeign, TLet, TCurrent>
  lookup<
    TNestedKey extends CollectionKey,
    TNestedAs extends string = string,
    TNestedLet extends LookupLet<ModelDocument<NoInfer<TNestedKey>>, TCurrent> =
      LookupLet<ModelDocument<NoInfer<TNestedKey>>, TCurrent>,
    TNestedPipeline extends ReadonlyArray<
      LookupStage<ModelDocument<NoInfer<TNestedKey>>, TNestedLet>
    > = ReadonlyArray<
      LookupStage<ModelDocument<NoInfer<TNestedKey>>, TNestedLet>
    >,
  >(
    options: LookupOptions<
      TCurrent,
      TNestedKey,
      TNestedAs,
      TNestedLet,
      TNestedPipeline
    >,
  ): LookupPipelineBuilder<
    TForeign,
    TLet,
    FlattenDoc<
      TCurrent &
        Record<TNestedAs, ResolveLookupItem<TNestedKey, TNestedPipeline>[]>
    >
  >
  unwind<TPath extends FieldRef<TCurrent>>(
    path: TPath,
    options?: {
      includeArrayIndex?: string
      preserveNullAndEmptyArrays?: boolean
    },
  ): LookupPipelineBuilder<TForeign, TLet, Unwound<TCurrent, TPath>>
  sort(
    sortSpec: StrictSort<TCurrent>,
  ): LookupPipelineBuilder<TForeign, TLet, TCurrent>
  limit(count: number): LookupPipelineBuilder<TForeign, TLet, TCurrent>
  skip(count: number): LookupPipelineBuilder<TForeign, TLet, TCurrent>
  project<
    const P extends StrictProjection<TCurrent> &
      Record<
        string,
        | ProjectionFlag
        | FieldExprInput<TCurrent>
        | ReadonlyArray<FieldRef<TCurrent>>
        | Document
      >,
  >(
    projection: P,
  ): LookupPipelineBuilder<
    TForeign,
    TLet,
    FlattenDoc<InferProjectedDoc<TCurrent, P>>
  >
  addFields<
    const F extends Record<
      string,
      FieldExprInput<TCurrent> | { $map: Document }
    > = Record<string, FieldExprInput<TCurrent> | { $map: Document }>,
  >(
    fields: F & SetObjectInput<TCurrent, TCurrent, string>,
  ): LookupPipelineBuilder<TForeign, TLet, MergeSetDoc<TCurrent, F>>
  set<
    const F extends Record<
      string,
      FieldExprInput<TCurrent> | { $map: Document }
    > = Record<string, FieldExprInput<TCurrent> | { $map: Document }>,
  >(
    fields: F & SetObjectInput<TCurrent, TCurrent, string>,
  ): LookupPipelineBuilder<TForeign, TLet, MergeSetDoc<TCurrent, F>>
  unset<TFields extends UnsetInput<TCurrent>>(
    fields: TFields,
  ): LookupPipelineBuilder<TForeign, TLet, ApplyUnsetDoc<TCurrent, TFields>>
  group<TOut extends Document>(
    groupSpec: LookupGroupSpec<TCurrent, TLet>,
  ): LookupPipelineBuilder<TForeign, TLet, TOut>
  count<TField extends CountFieldName>(
    field: TField,
  ): LookupPipelineBuilder<TForeign, TLet, Record<TField, number>>
}

export type LookupPipelineFn<
  TForeign extends Document,
  TLet = Record<string, LookupLetValue<Document>>,
  TOut extends Document = Document,
> = (
  builder: LookupPipelineBuilder<TForeign, TLet, TForeign>,
) => LookupPipelineBuilder<TForeign, TLet, TOut>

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

export interface LookupPipelineBuilderOptions<
  TCurrent extends Document,
  TForeignKey extends CollectionKey,
  TAs extends string,
  TLet extends LookupLet<ModelDocument<NoInfer<TForeignKey>>, TCurrent> =
    LookupLet<ModelDocument<NoInfer<TForeignKey>>, TCurrent>,
  TOut extends Document = Document,
> {
  from: TForeignKey
  let?: TLet
  pipeline: LookupPipelineFn<ModelDocument<NoInfer<TForeignKey>>, TLet, TOut>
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
  | LookupPipelineBuilderOptions<TCurrent, TForeignKey, TAs, TLet, Document>

export type PipelineCountItem<TPipeline> =
  TPipeline extends ReadonlyArray<infer S>
    ? S extends { $count: infer C extends CountFieldName }
      ? { [K in C]: number }
      : string
    : string

export type GroupResultFieldType<
  TForeign extends Document,
  Expr,
> = Expr extends { $sum: number | ExprRef<TForeign> }
  ? number
  : Expr extends { $avg: number | ExprRef<TForeign> }
    ? number
    : Expr extends { $min: infer MinV }
      ? MinV extends FieldRef<TForeign>
        ? ResolveRef<TForeign, MinV>
        : MinV
      : Expr extends { $max: infer MaxV }
        ? MaxV extends FieldRef<TForeign>
          ? ResolveRef<TForeign, MaxV>
          : MaxV
        : Expr extends { $first: infer FirstV }
          ? FirstV extends FieldRef<TForeign>
            ? ResolveRef<TForeign, FirstV>
            : FirstV
          : Expr extends { $last: infer LastV }
            ? LastV extends FieldRef<TForeign>
              ? ResolveRef<TForeign, LastV>
              : LastV
            : number

export type InferGroupOutput<TForeign extends Document, TGroup> =
  TGroup extends Record<string, object | number | string | boolean | null>
    ? {
        [K in Exclude<
          Extract<keyof TGroup, string>,
          '_id'
        >]: GroupResultFieldType<TForeign, TGroup[K]>
      }
    : Record<string, number>

export type PipelineGroupItem<TForeign extends Document, TPipeline> =
  TPipeline extends ReadonlyArray<infer S>
    ? S extends { $group: infer G }
      ? FlattenDoc<InferGroupOutput<TForeign, G>>
      : string
    : string

export type ResolveLookupItem<TForeignKey extends CollectionKey, TPipeline> =
  PipelineCountItem<TPipeline> extends string
    ? PipelineGroupItem<
        ModelDocument<NoInfer<TForeignKey>>,
        TPipeline
      > extends string
      ? ModelDocument<NoInfer<TForeignKey>>
      : PipelineGroupItem<ModelDocument<NoInfer<TForeignKey>>, TPipeline>
    : PipelineCountItem<TPipeline>

type StripLeadingDollar<P extends string> = P extends `$${infer Rest}`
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

export type IndexSortDirection = 1 | -1 | 'text'

export type StrictIndexKeys<T> =
  | {
      [P in FieldPath<T>]?: IndexSortDirection
    }
  | Record<string, 'text'>

export interface StrictIndexDefinition<T extends Document> {
  key: StrictIndexKeys<T>
  unique?: boolean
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
  lookup<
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
  project<TOut extends Document>(
    projection: StrictProjection<TCurrent> &
      Record<string, ProjectionFlag | FieldExprInput<TCurrent> | Document>,
  ): AggregateStageBuilder<TRoot, TOut>
  addFields<
    const F extends Record<
      string,
      FieldExprInput<TCurrent> | { $map: Document }
    > = Record<string, FieldExprInput<TCurrent> | { $map: Document }>,
  >(
    fields: F & SetObjectInput<TCurrent, TCurrent, string>,
  ): AggregateStageBuilder<TRoot, MergeSetDoc<TCurrent, F>>
  addFields<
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
  set<
    const F extends Record<
      string,
      FieldExprInput<TCurrent> | { $map: Document }
    > = Record<string, FieldExprInput<TCurrent> | { $map: Document }>,
  >(
    fields: F & SetObjectInput<TCurrent, TCurrent, string>,
  ): AggregateStageBuilder<TRoot, MergeSetDoc<TCurrent, F>>
  set<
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
