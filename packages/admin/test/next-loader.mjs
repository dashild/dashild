export async function resolve(specifier, context, nextResolve) {
  if (specifier === "next/link") {
    return nextResolve("next/link.js", context);
  }
  if (specifier === "next/navigation") {
    return nextResolve("next/navigation.js", context);
  }
  if (specifier === "next/image") {
    return nextResolve("next/image.js", context);
  }
  return nextResolve(specifier, context);
}
