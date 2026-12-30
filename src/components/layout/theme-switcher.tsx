"use client"

import { useSyncExternalStore } from "react"
import { ChevronDown, Laptop, Moon, Sun } from "lucide-react"
import { useTheme } from "next-themes"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup,
  DropdownMenuRadioItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

const choices = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Laptop },
] as const

type ThemePreference = (typeof choices)[number]["value"]
type ThemeSwitcherProps = {
  container?: HTMLElement | null
} & (
  | { value: ThemePreference; onValueChange: (value: ThemePreference) => void }
  | { value?: never; onValueChange?: never }
)

const subscribe = () => () => {}

function ThemeSwitcher({ value, onValueChange, container }: ThemeSwitcherProps) {
  const { theme, setTheme } = useTheme()
  const mounted = useSyncExternalStore(subscribe, () => true, () => false)
  const selected = value ?? (mounted ? theme : undefined)
  const current = choices.find(choice => choice.value === selected)
  const Icon = current?.icon ?? Laptop

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={current ? `Change theme, current selection ${current.label}` : "Change theme"}
          className="min-w-28 justify-between"
        >
          <Icon aria-hidden="true" />
          {current?.label ?? "Theme"}
          <ChevronDown aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent container={container} align="end">
        <DropdownMenuRadioGroup
          aria-label="Theme"
          value={selected ?? ""}
          onValueChange={next => {
            const choice = choices.find(option => option.value === next)
            if (!choice) return
            if (onValueChange) onValueChange(choice.value)
            else setTheme(choice.value)
          }}
        >
          {choices.map(({ value, label, icon: OptionIcon }) => (
            <DropdownMenuRadioItem key={value} value={value}>
              <OptionIcon aria-hidden="true" /> {label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

export { ThemeSwitcher, type ThemePreference, type ThemeSwitcherProps }
