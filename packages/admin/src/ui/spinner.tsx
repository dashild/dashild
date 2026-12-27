import { cn } from "cn"
import { Loader2Icon } from "lucide-react"

function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  const hidden =
    props["aria-hidden"] === true || props["aria-hidden"] === "true"
  return (
    <Loader2Icon
      data-slot="spinner"
      {...(hidden ? {} : { role: "status", "aria-label": "Loading" })}
      className={cn("size-4 animate-spin", className)}
      {...props}
    />
  )
}

export { Spinner }
