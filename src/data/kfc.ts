import type { Food } from '../types'

// KFC Österreich: nutrition per 100 g from the official product pages of kfc.co.at
// (read 2026-12-01 by scripts/kfc/fetch.py – generated, do not edit). No portion weights on the site.
export const KFC: Food[] = [
  { id: 'kfc-bombay-curry', name: 'Bombay Curry', brand: 'KFC', kcal: 353, p: 1.2, c: 9.3, f: 34.0, source: 'basic' },
  { id: 'kfc-chicken-popcorn', name: 'Chicken Popcorn', brand: 'KFC', kcal: 239, p: 15.9, c: 13.4, f: 13.8, source: 'basic' },
  { id: 'kfc-creamy-garlic', name: 'Creamy Garlic', brand: 'KFC', kcal: 479, p: 0.9, c: 6.1, f: 50.0, source: 'basic' },
  { id: 'kfc-crispy-pommes-large', name: 'Crispy Pommes large', brand: 'KFC', kcal: 252, p: 3.6, c: 37.0, f: 10.0, source: 'basic' },
  { id: 'kfc-crispy-pommes', name: 'Crispy Pommes regular', brand: 'KFC', kcal: 252, p: 3.6, c: 37.0, f: 10.0, source: 'basic' },
  { id: 'kfc-hot-tartare-inferno', name: 'Hot Tartare Inferno', brand: 'KFC', kcal: 348, p: 0.5, c: 6.8, f: 35.0, source: 'basic' },
  { id: 'kfc-ketchup', name: 'Ketchup', brand: 'KFC', kcal: 110, p: 1.7, c: 23.0, f: 0.1, source: 'basic' },
  { id: 'kfc-mayonnaise', name: 'Mayonnaise', brand: 'KFC', kcal: 488, p: 0.9, c: 4.7, f: 52.0, source: 'basic' },
  { id: 'kfc-real-kfc-sauce', name: 'Real KFC Sauce', brand: 'KFC', kcal: 435, p: 0.7, c: 6.9, f: 45.0, source: 'basic' },
  { id: 'kfc-say-cheese', name: 'Say Cheese', brand: 'KFC', kcal: 163, p: 1.0, c: 8.7, f: 13.0, source: 'basic' },
  { id: 'kfc-smoky-bbq', name: 'Smoky BBQ', brand: 'KFC', kcal: 230, p: 1.2, c: 55.0, f: 0.5, source: 'basic' },
  { id: 'kfc-sweet-and-sour-kiss', name: 'Sweet and Sour Kiss', brand: 'KFC', kcal: 179, p: 0.5, c: 43.0, f: 0.5, source: 'basic' },
  { id: 'kfc-the-original-burger', name: 'The Original Burger', brand: 'KFC', kcal: 269, p: 13.0, c: 24.0, f: 13.0, source: 'basic' },
  { id: 'kfc-the-original-onion-rings', name: 'The Original Onion Rings', brand: 'KFC', kcal: 215, p: 3.0, c: 26.0, f: 10.5, source: 'basic' },
  { id: 'kfc-truffle-deluxe', name: 'Truffle Deluxe', brand: 'KFC', kcal: 527, p: 1.1, c: 4.9, f: 56.0, source: 'basic' },
  { id: 'kfc-twister', name: 'Twister', brand: 'KFC', kcal: 255, p: 11.0, c: 20.0, f: 14.0, source: 'basic' },
  { id: 'kfc-twister-deluxe', name: 'Twister Deluxe', brand: 'KFC', kcal: 248, p: 10.0, c: 21.0, f: 14.0, source: 'basic' },
  { id: 'kfc-veggie-burger', name: 'Veggie Original Deluxe Burger', brand: 'KFC', kcal: 214, p: 7.4, c: 23.0, f: 10.0, source: 'basic' },
  { id: 'kfc-veggie-twister', name: 'Veggie Twister', brand: 'KFC', kcal: 245, p: 7.1, c: 25.0, f: 13.0, source: 'basic' },
]
