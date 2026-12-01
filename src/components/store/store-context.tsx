"use client";

import { createContext, useContext } from "react";
import { formatPrice } from "@/lib/utils";

type StoreInfo = { currency: string; shippingFee: number; freeShippingOver: number };

const Ctx = createContext<StoreInfo>({ currency: "Rs.", shippingFee: 250, freeShippingOver: 5000 });

export function StoreInfoProvider({ value, children }: { value: StoreInfo; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStoreInfo() {
  const info = useContext(Ctx);
  return { ...info, price: (n: number) => formatPrice(n, info.currency) };
}
