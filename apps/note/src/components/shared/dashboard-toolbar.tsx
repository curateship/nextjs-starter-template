import * as React from "react"
import { SearchIcon, XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { SelectTrigger } from "@/components/ui/select"
import { useEffectBeforePaint } from "@/lib/hooks/use-effect-before-paint"
import { cn } from "@/lib/utils"

function DashboardToolbar({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:gap-3",
        className
      )}
      {...props}
    />
  )
}

function DashboardToolbarTitle({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn("flex flex-1 items-center gap-2 sm:gap-2.5", className)}
      {...props}
    />
  )
}

function DashboardToolbarControls({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2", className)} {...props} />
  )
}

const dashboardToolbarButtonGroupClassName =
  "flex h-8 overflow-hidden rounded-lg border"
const dashboardToolbarButtonGroupItemClassName =
  "h-full border-0 first:rounded-r-none last:rounded-l-none"
const dashboardToolbarButtonActiveClassName =
  "border-primary bg-primary bg-clip-border text-primary-foreground hover:bg-primary hover:text-primary-foreground"

function DashboardToolbarSearch({
  className,
  inputClassName,
  fitPlaceholder = false,
  placeholder,
  ...props
}: React.ComponentProps<typeof Input> & {
  inputClassName?: string
  /** The words in the empty box become "Search" while they would be cut. */
  fitPlaceholder?: boolean
}) {
  const hasValue = props.value != null && String(props.value).length > 0
  const boxRef = React.useRef<HTMLDivElement>(null)
  const wordsRef = React.useRef<HTMLSpanElement>(null)
  const [short, setShort] = React.useState(false)
  useEffectBeforePaint(() => {
    const box = boxRef.current
    const words = wordsRef.current
    if (!box || !words || typeof ResizeObserver === "undefined") return
    const watch = new ResizeObserver(() => {
      // 40px for the magnifying glass, 12 at the end.
      if (box.clientWidth) setShort(words.offsetWidth > box.clientWidth - 52)
    })
    watch.observe(box)
    watch.observe(words)
    return () => watch.disconnect()
  }, [placeholder])

  return (
    <div ref={boxRef} className={cn("relative min-w-0 flex-1 sm:flex-none", className)}>
      {fitPlaceholder ? (
        <span aria-hidden className="absolute inset-0 -z-10 overflow-hidden">
          <span ref={wordsRef} className="invisible absolute text-sm whitespace-nowrap">
            {placeholder}
          </span>
        </span>
      ) : null}
      <SearchIcon
        className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground sm:size-5"
        aria-hidden="true"
      />
      <Input
        type="text"
        inputMode="search"
        autoComplete="off"
        className={cn(
          "h-8 w-full pl-9 text-sm sm:w-[180px] sm:pl-10 lg:w-[240px]",
          hasValue && "pr-8",
          inputClassName
        )}
        placeholder={short ? "Search" : placeholder}
        {...props}
      />
      {hasValue ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          onClick={() =>
            props.onChange?.({
              target: { value: "" },
              currentTarget: { value: "" },
            } as React.ChangeEvent<HTMLInputElement>)
          }
          aria-label="Clear search"
        >
          <XIcon aria-hidden="true" />
        </Button>
      ) : null}
    </div>
  )
}

function DashboardToolbarSelectTrigger({
  className,
  ...props
}: React.ComponentProps<typeof SelectTrigger>) {
  return (
    <SelectTrigger
      className={cn("h-8 w-fit text-sm", className)}
      {...props}
    />
  )
}

function DashboardToolbarButton({
  className,
  ...props
}: React.ComponentProps<typeof Button>) {
  return (
    <Button
      size="sm"
      className={cn("h-8 w-fit gap-2", className)}
      {...props}
    />
  )
}

export {
  DashboardToolbarButton,
  DashboardToolbar,
  DashboardToolbarControls,
  dashboardToolbarButtonActiveClassName,
  dashboardToolbarButtonGroupClassName,
  dashboardToolbarButtonGroupItemClassName,
  DashboardToolbarSearch,
  DashboardToolbarSelectTrigger,
  DashboardToolbarTitle,
}
