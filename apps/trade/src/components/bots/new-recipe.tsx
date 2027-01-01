import { NewRecord, NewText } from "@/components/shared/three-panel/new-record"
import { createRecipe, getRecipeErrorMessage, type RecipeDetail } from "@/lib/api/trade/recipes"

/** New recipe: one name. In the Recipes header, under that list while it is empty, and as the left header's +. */
export function NewRecipe({ left, onCreated }: { left?: boolean; onCreated: (recipe: RecipeDetail) => unknown }) {
  return (
    <NewRecord
      noun="recipe"
      left={left}
      empty={{ name: "" }}
      missing={({ name }) => (name.trim() ? {} : { name: "Recipe name is required." })}
      create={({ name }) => createRecipe(name.trim())}
      onCreated={onCreated}
      describeError={getRecipeErrorMessage}
    >
      {(form) => <NewText form={form} name="name" label="Recipe name" max={80} example="DCA on watched coins" autoFocus />}
    </NewRecord>
  )
}
