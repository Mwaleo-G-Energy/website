// Finding a product by what the shopper types: a model code such as "IVEM6048-II", or part of one, wherever it sits in the name.
// Case, spaces, hyphens, slashes and other symbols are ignored, in what was typed and in the name, so "ivem 6048" finds "IVEM6048-II".

const squash = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

// Every word typed must appear in the name. A search with nothing to look for matches every product.
export const nameMatchesSearch = (name: string | null | undefined, search: string): boolean => {
  const words = search.split(/\s+/).map(squash).filter(Boolean);
  if (words.length === 0) return true;
  const squashed = squash(name ?? "");
  return words.every((word) => squashed.includes(word));
};
