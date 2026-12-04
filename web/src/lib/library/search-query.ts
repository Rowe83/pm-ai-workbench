export type SearchQueryState = {
  draft: string
  committed: string
}

export type SearchQueryAction =
  | { type: "setDraft"; value: string }
  | { type: "submit" }
  | { type: "reset" }

export const initialSearchQueryState: SearchQueryState = {
  draft: "",
  committed: "",
}

export const searchQueryReducer = (
  state: SearchQueryState,
  action: SearchQueryAction
): SearchQueryState => {
  switch (action.type) {
    case "setDraft":
      return { ...state, draft: action.value }
    case "submit":
      return { ...state, committed: state.draft.trim() }
    case "reset":
      return initialSearchQueryState
    default:
      return state
  }
}

export const shouldUseRetrieve = (
  committed: string,
  opts: { isDesign: boolean; isNeed: boolean; isGeneral?: boolean }
): boolean =>
  Boolean(committed.trim()) &&
  !opts.isDesign &&
  !opts.isNeed &&
  !opts.isGeneral
