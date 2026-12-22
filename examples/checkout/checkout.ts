import { debit } from "./money";
type State = { balance: number; seen: string[] };
type Payment = { id: string; amount: number };

export function charge(state: State, request: Payment): State {
  return {
    balance: debit(state.balance, request.amount),
    seen: [...state.seen, request.id],
  };
}

export function chargeOnce(state: State, request: Payment): State {
  if (state.seen.includes(request.id)) return state;
  return charge(state, request);
}
