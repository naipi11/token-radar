// A protocol's farm plan: six concrete steps, each naming the action, what it
// costs and how long it takes. Every step is derived from the protocol's own
// record (name, category, chains, TVL, age), never from a hand-written list
// of names: the same builder writes every protocol's plan, and the numbers in
// it are the snapshot's numbers.

import type { SnapshotProtocol } from './model.ts';

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 1_000_000_000) return 250;
  if (p.tvl_usd >= 100_000_000) return 150;
  if (p.tvl_usd >= 10_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** The protocol's TVL in a readable short form, for a step's own numbers. */
function tvlShort(p: SnapshotProtocol): string {
  if (p.tvl_usd >= 1_000_000_000) return `$${(p.tvl_usd / 1_000_000_000).toFixed(2)}B`;
  return `$${Math.round(p.tvl_usd / 1_000_000)}M`;
}

/** The protocol's age in words, for the hold step. */
function ageWords(age: number | null): string {
  if (age === null) return 'with no token recorded yet';
  if (age < 90) return `only ${age} days old with no token recorded yet`;
  if (age < 365) return `${age} days old with no token recorded yet`;
  const years = (age / 365).toFixed(1);
  return `${years} years old with no token recorded yet`;
}

/** The category's one action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) {
    return `Supply $${capital} of USDC to ${name} on ${chain} and keep the loan position open.`;
  }
  if (c.includes('dex') || c.includes('amm') || c.includes('liquidity')) {
    return `Provide $${capital} of liquidity to ${name}'s deepest USDC pool on ${chain} and keep the position open.`;
  }
  if (c.includes('curator') || c.includes('allocator') || c.includes('vault')) {
    return `Deposit $${capital} into a ${name} vault on ${chain} and hold the vault shares.`;
  }
  if (c.includes('yield') || c.includes('leveraged farm') || c.includes('farm')) {
    return `Deposit $${capital} into ${name}'s highest-TVL yield vault on ${chain} and keep the receipt token.`;
  }
  if (c.includes('rwa')) {
    return `Mint $${capital} of ${name}'s yield-bearing asset on ${chain} and hold it in your wallet.`;
  }
  if (c.includes('bridge') || c.includes('cross chain')) {
    return `Bridge $${capital} of USDC into ${chain} through ${name} and use the bridged funds inside its app.`;
  }
  if (c.includes('staking') || c.includes('restak')) {
    return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token.`;
  }
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) {
    return `Deposit $${capital} of USDC as margin on ${name} on ${chain} and open one small hedged trade.`;
  }
  if (c.includes('prediction')) {
    return `Fund $${capital} into ${name} on ${chain} and place one position on a market that settles within a month.`;
  }
  if (c.includes('stable')) {
    return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain} and hold it.`;
  }
  if (c.includes('insurance')) {
    return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  }
  if (c.includes('payment')) {
    return `Route $${capital} of payments through ${name} on ${chain} and keep the wallet funded.`;
  }
  if (c.includes('chain')) {
    return `Bridge $${capital} of USDC to ${name}'s chain and use it in the chain's own apps.`;
  }
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** One step as a single string: the action, then its cost and time, inside the gate's 20..600 characters. */
function stepText(action: string, cost: string, time: string): string {
  let s = `${action} Cost: ${cost}. Time: ${time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The weekly qualifying action, by category: the habit that keeps a wallet active. */
function weeklyActionFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return 'a supply, a borrow or a repayment';
  if (c.includes('dex') || c.includes('amm') || c.includes('liquidity')) return 'a swap or a liquidity adjustment';
  if (c.includes('curator') || c.includes('allocator') || c.includes('vault') || c.includes('yield') || c.includes('farm')) {
    return 'a deposit, a rebalance or a vote';
  }
  if (c.includes('bridge') || c.includes('cross chain')) return 'a bridge or a swap';
  if (c.includes('staking') || c.includes('restak')) return 'a stake or a reward claim';
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('options')) return 'a trade or a margin top-up';
  if (c.includes('prediction')) return 'a position on a market that settles soon';
  if (c.includes('rwa')) return 'a mint or a redemption';
  if (c.includes('stable')) return 'a mint or a deposit';
  if (c.includes('insurance')) return 'a policy renewal or a claim check';
  return 'a deposit, a swap, a borrow or a vote';
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time.
 * The plan reads the protocol's own record, so a lending market's plan says
 * supply, a vault's plan says deposit, and a bridge's plan says bridge.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): string[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const weekly = weeklyActionFor(p);
  const gas = capital >= 150 ? 8 : 4;
  const steps: Array<[string, string, string]> = [
    [
      `Set up a fresh wallet for ${p.name} farming on ${chain} and fund it with $${capital + 20} in USDC, keeping the seed phrase offline and never sharing it.`,
      'about $3 of gas for the first transaction',
      '10 minutes',
    ],
    [
      `${action} ${p.name} holds ${tvlShort(p)} in TVL, so a $${capital} position is small enough to enter and exit cleanly.`,
      `$${capital} of capital and about $${gas} of gas`,
      '15 minutes to set up',
    ],
    [
      `Do one qualifying action every week on ${p.name}, such as ${weekly}, so the wallet stays active across snapshots.`,
      'about $2 of gas a week',
      '10 minutes a week',
    ],
    [
      `Hold the position for at least ${hold} days without withdrawing; ${p.name} is ${ageWords(age)}, so a hold that spans more than one monthly snapshot matches its history.`,
      `the $${capital} stays in the position`,
      `${hold} days`,
    ],
    [
      `Check ${p.name}'s own points or rewards page once a week and finish any task it lists; use only links the protocol itself publishes, never links from messages or ads.`,
      'free to check, and never pay to claim',
      '10 minutes a week',
    ],
    [
      `Write the wallet, the dates, the amounts and every transaction hash in a farm log, and decide your exit before any claim window opens so you can unwind in one session.`,
      'nothing but the log',
      '5 minutes',
    ],
  ];
  return steps.map(([actionText, cost, time]) => stepText(actionText, cost, time));
}
