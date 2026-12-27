"use client";
import { useSyncExternalStore } from "react";
import { sampleItems, type Entry } from "./model";
const seed = sampleItems();
let rows = seed;
const subscribers = new Set<() => void>();
export const getDemoItems = () => rows;
export function storeDemoItems(next: Entry[]) {
  rows = next;
  subscribers.forEach((fn) => fn());
}
function subscribe(fn: () => void) {
  subscribers.add(fn);
  return () => {
    subscribers.delete(fn);
  };
}
export function useDemoItems() {
  return useSyncExternalStore(subscribe, getDemoItems, () => seed);
}
