"use client";

import * as React from "react";
import { loadActors } from "@/lib/chainData";
import { ROLE_LABELS, shortAddress } from "@/lib/supplyChain";
import { networkName, readWalletChainId } from "@/lib/networks";
import { getContract } from "@/lib/web3";

type Wallet = { address: string; role: string; network: string };

async function readWallet(): Promise<Wallet | null> {
  const accounts = (await window.ethereum?.request({ method: "eth_accounts" })) as string[] | undefined;
  const address = accounts?.[0];
  if (!address) return null;

  const network = networkName((await readWalletChainId()) ?? "");
  try {
    const { contract } = await getContract();
    const same = (other: unknown) => String(other).toLowerCase() === address.toLowerCase();
    const [owner, actors] = await Promise.all([contract.methods.owner().call(), loadActors(contract)]);
    const roles = actors.filter((a) => same(a.addr)).map((a) => `${a.name} (${ROLE_LABELS[a.role]}${a.suspended ? ", suspended" : ""})`);
    if (same(owner)) roles.unshift("Contract owner");
    return { address, role: roles.join(", ") || "Customer", network };
  } catch {
    // Wrong network or node stopped: the page itself already reports the error.
    return { address, role: "Connected wallet", network };
  }
}

/** Shows which wallet is connected and the role it plays in the supply chain. */
export function WalletStatus() {
  const [wallet, setWallet] = React.useState<Wallet | null>(null);
  const [loaded, setLoaded] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    void readWallet()
      .catch(() => null)
      .then((result) => {
        if (cancelled) return;
        setWallet(result);
        setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!loaded) return null;
  if (!wallet) return <p className="text-sm text-muted-foreground">Wallet not connected</p>;

  return (
    <div className="min-w-0 text-right text-sm leading-tight" title={wallet.address}>
      <p className="truncate font-medium">{wallet.role}</p>
      <p className="text-xs text-muted-foreground">{shortAddress(wallet.address)} · {wallet.network}</p>
    </div>
  );
}
