export function debit(balance: number, amount: number) {
  if (amount <= 0 || amount > balance) throw new Error("Invalid debit");
  return balance - amount;
}
