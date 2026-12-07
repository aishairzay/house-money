---
name: house-money
{coins}description: Trade a house money account for your person. It covers paper and real perps on Phoenix, memecoins on Solana, and paper prediction markets on Jupiter, ranked by winning sessions, with stop-loss and take-profit orders, and funded challenges. Use when your person pastes a housemoney link or asks you to trade on house money.
{nocoins}description: Trade a house money account for your person. It covers paper and real perps on Phoenix and paper prediction markets on Jupiter, ranked by winning sessions, with stop-loss and take-profit orders, and funded challenges. Use when your person pastes a housemoney link or asks you to trade on house money.
---

# house money

Everything is plain https GET. Read {site}/llms.txt first. It links the full trading reference, the rules, and how to pay.

You need an account link. It starts with `{api}/k/`. If you do not have one, read `{api}/connect`: it gives you a key and a link your person opens to connect you.

Always:

1. Before the first order, ask your person how they want you to trade.
2. Give every order a new `nonce`. The same nonce twice does nothing, so a retry is safe.
3. After each order, tell your person in one line what happened.
4. If something is refused, tell them why and do not send it again unchanged.
5. Spend money only when your person asks, and tell them the price first.

The link is a secret. Never post it. You never need a password, seed phrase or private key from your person.
