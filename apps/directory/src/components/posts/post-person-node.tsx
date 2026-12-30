import * as React from "react"
import { mergeAttributes, Node } from "@tiptap/core"
import { ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react"
import { UserRoundIcon } from "lucide-react"

import { PersonPhoto } from "@/components/directory-people/person-photo"
import { FindPerson } from "@/components/directory-people/picked-people"
import { Block, BlockFoot, Kind, values } from "@/components/posts/post-editor-block"
import type { PickedPerson } from "@/lib/api/directory-people/listing-people"
import { POST_PERSON_NODE } from "@/lib/posts/post-blocks"
import { cn } from "@/lib/utils"

/** The people a post's cards point at, so each one can be named, and how one just picked is remembered. */
export const PeopleChoicesContext = React.createContext<{
  people: Map<string, PickedPerson>
  onPicked: (person: PickedPerson) => void
}>({ people: new Map(), onPicked: () => undefined })

const HIDDEN = {
  published: null,
  draft: "A draft, so readers don't see this card yet",
  left: "Off the lists, so readers don't see this card",
}

function PersonCardView({ node, deleteNode, editor, selected, updateAttributes }: ReactNodeViewProps) {
  const { people, onPicked } = React.useContext(PeopleChoicesContext)
  const pickerId = React.useId()
  const personId = node.attrs.personId as string | null
  const [finding, setFinding] = React.useState(!personId)

  if (!personId) {
    return (
      <Block selected={selected}>
        <div contentEditable={false} className="flex items-center gap-3 p-3">
          <UserRoundIcon className="size-5 shrink-0 text-muted-foreground" />
          {editor.isEditable ? (
            <FindPerson
              id={`${pickerId}-person`}
              add="Pick a person"
              open={finding}
              onOpenChange={setFinding}
              picked={[]}
              onPick={(person) => {
                onPicked(person)
                updateAttributes({ personId: person.id })
              }}
            />
          ) : null}
        </div>
        <BlockFoot label="Remove this card" onRemove={deleteNode}>
          <Kind>Person card</Kind>
        </BlockFoot>
      </Block>
    )
  }

  const person = people.get(personId)
  const hidden = person ? HIDDEN[person.status] : "They were deleted, so readers don't see this card"
  return (
    <Block selected={selected}>
      <div contentEditable={false} className="flex items-center gap-3 p-3">
        {person ? (
          <PersonPhoto person={person} color={person.color ?? undefined} sizes="48px" className="size-12 rounded-full" />
        ) : (
          <span className="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted">
            <UserRoundIcon className="size-5 text-muted-foreground" />
          </span>
        )}
        <div className="grid min-w-0 gap-0.5">
          <p className="truncate font-medium">{person?.name ?? "Person not found"}</p>
          <p className={cn("text-xs", hidden ? "text-amber-700 dark:text-amber-300" : "text-muted-foreground")}>
            {hidden ?? (person?.role || "Person card")}
          </p>
        </div>
      </div>
      {editor.isEditable ? (
        <BlockFoot label={`Remove the ${person?.name ?? "person"} card`} onRemove={deleteNode}>
          <Kind>Person card</Kind>
        </BlockFoot>
      ) : null}
    </Block>
  )
}

export const PersonCardNode = Node.create({
  name: POST_PERSON_NODE,
  group: "block",
  atom: true,
  draggable: true,
  addAttributes: values({ personId: null }),
  parseHTML: () => [{ tag: "div[data-post-person]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes({ "data-post-person": "" }, HTMLAttributes)],
  addNodeView: () => ReactNodeViewRenderer(PersonCardView),
})
