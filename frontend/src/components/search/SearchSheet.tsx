import { useRef, useState } from 'react'
import { ChevronDown, ScanBarcode, Search, Sparkles, Zap } from 'lucide-react'
import { Button, Tab, TabList, TabPanel, TabPanels, Tabs, type Key } from 'react-aria-components'
import { useTranslation } from 'react-i18next'
import type { Food } from '../../lib/openFoodFacts'
import AiMeal from './AiMeal'
import BarcodeScan from './BarcodeScan'
import FoodSearch from './FoodSearch'
import QuickAdd from './QuickAdd'

const tabs = [
  { id: 'search', icon: Search, titleKey: 'search.tabs.search' },
  { id: 'scan', icon: ScanBarcode, titleKey: 'search.tabs.scan' },
  { id: 'quickAdd', icon: Zap, titleKey: 'search.tabs.quickAdd' },
  { id: 'ai', icon: Sparkles, titleKey: 'search.tabs.ai' },
] as const

export type SearchTab = (typeof tabs)[number]['id']

const tabStyle = [
  'flex flex-1 cursor-pointer flex-col items-center justify-center gap-1 text-xs outline-none transition duration-150',
  'data-[focus-visible]:outline-2 data-[focus-visible]:-outline-offset-2 data-[focus-visible]:outline-accent',
].join(' ')

type SearchSheetProps = {
  /** A search result was pressed: adds the food (with `grams`, if given), or removes it if it was already added. */
  onToggle: (food: Food, grams?: number) => void
  /** A scanned product, a quick add or an AI estimate was confirmed. `grams`: the quantity to add, if known. */
  onAdd: (food: Food, grams?: number) => void
  selectedCodes: ReadonlySet<string>
  /** The tab shown when the page opens. Defaults to the search. */
  initialTab?: SearchTab
}

/**
 * Bottom sheet of the search page. Collapsed, only the tab row shows; pressing a tab expands it.
 * Not a modal: the rest of the page stays usable while it is open.
 */
export default function SearchSheet({ onToggle, onAdd, selectedCodes, initialTab = 'search' }: SearchSheetProps) {
  const { t } = useTranslation()
  const tabListRef = useRef<HTMLDivElement>(null)
  // Separate from `expanded`: React Aria always wants a selected tab, even when collapsed.
  const [tab, setTab] = useState<Key>(initialTab)
  // Opens expanded: the page was opened to search.
  const [expanded, setExpanded] = useState(true)

  function collapse() {
    // The panel becomes inert: keep the focus inside the sheet.
    tabListRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus()
    setExpanded(false)
  }

  return (
    <Tabs
      selectedKey={tab}
      // Also called when the selected tab is pressed again, which reopens the sheet.
      onSelectionChange={(key) => {
        setTab(key)
        setExpanded(true)
      }}
      className="shrink-0 rounded-t-[28px] border border-b-0 border-line bg-paper pb-[env(safe-area-inset-bottom)]"
    >
      <TabList ref={tabListRef} aria-label={t('search.tabsLabel')} className="flex h-16">
        {tabs.map(({ id, icon: Icon, titleKey }) => (
          <Tab
            key={id}
            id={id}
            className={({ isSelected }) =>
              `${tabStyle} ${isSelected && expanded ? 'font-black text-accent' : 'text-ink-2 data-[hovered]:text-ink'}`
            }
          >
            <Icon className="size-6" aria-hidden />
            {t(titleKey)}
          </Tab>
        ))}
      </TabList>
      <div
        inert={!expanded}
        className={`flex flex-col overflow-hidden transition-[height] duration-200 motion-reduce:transition-none ${expanded ? 'h-[60svh]' : 'h-0'}`}
      >
        <Button
          aria-label={t('search.collapse')}
          onPress={collapse}
          className="mx-auto flex size-11 shrink-0 items-center justify-center rounded-full outline-none transition duration-150 data-[hovered]:bg-field data-[focus-visible]:outline-2 data-[focus-visible]:-outline-offset-2 data-[focus-visible]:outline-accent"
        >
          <ChevronDown className="size-6" aria-hidden />
        </Button>
        <TabPanels className="flex min-h-0 flex-1 flex-col">
          {/* Stays mounted, so the query and results survive a switch to another tab. */}
          <TabPanel
            id="search"
            shouldForceMount
            className="flex min-h-0 flex-1 flex-col outline-none data-[inert]:hidden data-[focus-visible]:outline-2 data-[focus-visible]:-outline-offset-2 data-[focus-visible]:outline-accent"
          >
            <FoodSearch onSelect={onToggle} selectedCodes={selectedCodes} />
          </TabPanel>
          <TabPanel
            id="scan"
            className="flex min-h-0 flex-1 overflow-y-auto px-page outline-none scrollbar-none data-[focus-visible]:outline-2 data-[focus-visible]:-outline-offset-2 data-[focus-visible]:outline-accent"
          >
            {/* Stays mounted while collapsed (the tab is still selected), but the camera goes off. */}
            <BarcodeScan onSelect={onAdd} selectedCodes={selectedCodes} active={expanded} />
          </TabPanel>
          <TabPanel
            id="quickAdd"
            className="flex min-h-0 flex-1 overflow-y-auto px-page outline-none scrollbar-none data-[focus-visible]:outline-2 data-[focus-visible]:-outline-offset-2 data-[focus-visible]:outline-accent"
          >
            <QuickAdd onAdd={onAdd} />
          </TabPanel>
          {/* Stays mounted, so the photos and a running estimate survive a switch to another tab. */}
          <TabPanel
            id="ai"
            shouldForceMount
            className="flex min-h-0 flex-1 overflow-y-auto px-page outline-none scrollbar-none data-[inert]:hidden data-[focus-visible]:outline-2 data-[focus-visible]:-outline-offset-2 data-[focus-visible]:outline-accent"
          >
            <AiMeal onAdd={onAdd} active={expanded && tab === 'ai'} />
          </TabPanel>
        </TabPanels>
      </div>
    </Tabs>
  )
}
