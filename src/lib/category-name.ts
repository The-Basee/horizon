/** A category of the kit as a person reads it: `ai` is "AI", and `database` "Database". */
export function categoryName(category: string): string {
  return category === 'ai' ? 'AI' : category.charAt(0).toUpperCase() + category.slice(1)
}
