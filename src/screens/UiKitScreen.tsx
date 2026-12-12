import React, { useState } from 'react';
import { useHabitatStore } from '../store/useHabitatStore';
import { saveSettings } from '../lib/sync';
import type { ThemeVariant } from '../types/habitat';
import {
  Badge,
  BalloonToast,
  BottomSheet,
  Button,
  CalendarCell,
  Checkbox,
  ContextMenu,
  Dialog,
  EmptyState,
  HeatmapCell,
  HourglassLoader,
  ListRow,
  PixelRing,
  Popover,
  ProgressBar,
  Radio,
  SearchField,
  SegmentedControl,
  Select,
  Skeleton,
  Slider,
  Stepper,
  Tabs,
  TagChip,
  TextField,
  Toggle,
  Tooltip,
  Window,
} from '../ui';

const THEME_OPTIONS: { value: ThemeVariant; label: string }[] = [
  { value: 'teal', label: 'Teal' },
  { value: 'terminal', label: 'Terminal' },
  { value: 'fluorescent', label: 'Fluorescent' },
  { value: 'amber', label: 'Amber LCD' },
];

export const UiKitScreen: React.FC = () => {
  const { settings } = useHabitatStore();
  const [seg, setSeg] = useState<'week' | 'month' | 'year'>('month');
  const [tab, setTab] = useState<'controls' | 'inputs' | 'data'>('controls');
  const [toggleOn, setToggleOn] = useState(true);
  const [checked, setChecked] = useState(true);
  const [radio, setRadio] = useState<'a' | 'b'>('a');
  const [stepVal, setStepVal] = useState(5);
  const [sliderVal, setSliderVal] = useState(65);
  const [search, setSearch] = useState('water');
  const [selVal, setSelVal] = useState('health');
  const [chipSelected, setChipSelected] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [popOpen, setPopOpen] = useState(false);

  const density = settings.density ?? 'comfortable';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-3)' }}>
      <Window
        title="UI-KIT.SYS — Living Design System v2"
        headerRight={<Badge tone="accent">{density}</Badge>}
      >
        <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)', alignItems: 'center', justifyContent: 'space-between' }}>
            <SegmentedControl
              ariaLabel="Theme switcher"
              options={THEME_OPTIONS}
              value={settings.theme}
              onChange={(theme) => void saveSettings({ theme })}
            />
            <SegmentedControl
              ariaLabel="Density switcher"
              options={[
                { value: 'comfortable', label: 'Comfortable' },
                { value: 'compact', label: 'Compact' },
              ]}
              value={density}
              onChange={(d) => void saveSettings({ density: d })}
            />
          </div>

          <Tabs
            ariaLabel="UI Kit sections"
            items={[
              { id: 'controls', label: 'Controls' },
              { id: 'inputs', label: 'Inputs & Overlays' },
              { id: 'data', label: 'Data & States' },
            ]}
            activeId={tab}
            onChange={setTab}
          />
        </div>
      </Window>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 'var(--sp-3)' }}>
        <Window title="Buttons & States">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)' }}>
            <Button variant="primary">Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="danger">Danger</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="icon" aria-label="Add">+</Button>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)', marginTop: 'var(--sp-2)' }}>
            <Button visualState="hover">Hover</Button>
            <Button pressed visualState="pressed">Pressed</Button>
            <Button disabled>Disabled</Button>
            <Button loading>Loading</Button>
            <Tooltip text="Keyboard: Ctrl+K">
              <Button compact>Tooltip</Button>
            </Tooltip>
          </div>
        </Window>

        <Window title="Selection Controls">
          <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
            <SegmentedControl
              ariaLabel="Time range"
              options={[
                { value: 'week', label: '7D' },
                { value: 'month', label: '30D' },
                { value: 'year', label: '1Y' },
              ]}
              value={seg}
              onChange={setSeg}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-3)' }}>
              <Toggle checked={toggleOn} onChange={setToggleOn} label="Sound" />
              <Checkbox checked={checked} onChange={setChecked} label="Show archived" />
              <Checkbox checked={false} onChange={() => {}} label="Disabled" disabled />
            </div>
            <div style={{ display: 'flex', gap: 'var(--sp-3)' }}>
              <Radio checked={radio === 'a'} onChange={() => setRadio('a')} label="Option A" />
              <Radio checked={radio === 'b'} onChange={() => setRadio('b')} label="Option B" />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 'var(--sp-2)' }}>
              <Stepper value={stepVal} min={0} max={8} label="Glasses" onChange={setStepVal} />
              <div style={{ display: 'flex', gap: 'var(--sp-1)' }}>
                <TagChip label="Health" selected={chipSelected} onClick={() => setChipSelected((v) => !v)} />
                <TagChip label="Work" />
              </div>
            </div>
            <Slider label="Atmosphere" value={sliderVal} unit="%" onChange={setSliderVal} />
          </div>
        </Window>

        <Window title="Inputs & Custom Select">
          <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
            <SearchField value={search} onChange={setSearch} placeholder="Search habits..." />
            <TextField label="Habit name" placeholder="e.g. Read 20 pages" hint="Kept short for mobile rows." />
            <TextField label="Validation error" defaultValue="" error="Enter a habit name to continue." />
            <TextField label="Disabled field" defaultValue="Read-only value" disabled />
            <Select
              label="Category (custom retro dropdown)"
              value={selVal}
              onChange={setSelVal}
              options={[
                { value: 'health', label: 'Health' },
                { value: 'mind', label: 'Mind' },
                { value: 'work', label: 'Work' },
                { value: 'rest', label: 'Rest' },
              ]}
            />
          </div>
        </Window>

        <Window title="Progress, Badges & Rows">
          <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)', alignItems: 'center' }}>
              <PixelRing percent={72} />
              <Badge>Default</Badge>
              <Badge tone="accent">Active</Badge>
              <Badge tone="success">Synced</Badge>
              <Badge tone="danger">Alert</Badge>
            </div>
            <ProgressBar value={5} max={8} segments={8} label="Water goal" />
            <ListRow
              accentColor="var(--ui-accent)"
              title="Drink Water"
              subtitle="5 / 8 glasses · 4d streak"
              trailing={<Button compact variant="primary">Done</Button>}
            />
            <ListRow
              selected
              title="Selected Item"
              subtitle="Inverted bar on Amber LCD"
              trailing={<Badge>Sel</Badge>}
            />
          </div>
        </Window>

        <Window title="Calendar & Heatmap Cells">
          <div style={{ display: 'grid', gap: 'var(--sp-3)' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 'var(--sp-1)' }}>
              <CalendarCell dayNumber={10} ratioText="2/4" ariaLabel="Day 10" />
              <CalendarCell dayNumber={11} ratioText="4/4" hasNote ariaLabel="Day 11" />
              <CalendarCell dayNumber={12} ratioText="1/3" selected hasNote ariaLabel="Day 12 selected" />
              <CalendarCell dayNumber={13} ratioText="0/3" ariaLabel="Day 13" />
              <CalendarCell dayNumber={14} outside ariaLabel="Day 14 outside" />
            </div>
            <div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xs)', marginBottom: 'var(--sp-1)' }}>
                untracked · 0 · 1 · 2 · 3 · 4
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 32px))', gap: 'var(--sp-1)' }}>
                <HeatmapCell level="untracked" label="Untracked" />
                <HeatmapCell level={0} label="Level 0" />
                <HeatmapCell level={1} label="Level 1" />
                <HeatmapCell level={2} label="Level 2" />
                <HeatmapCell level={3} label="Level 3" />
                <HeatmapCell level={4} label="Level 4" />
              </div>
            </div>
          </div>
        </Window>

        <Window title="Overlays, Loaders & Toast">
          <div style={{ display: 'grid', gap: 'var(--sp-2)' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--sp-2)', position: 'relative' }}>
              <Button compact onClick={() => setDialogOpen(true)}>Dialog</Button>
              <Button compact onClick={() => setSheetOpen(true)}>BottomSheet</Button>
              <Button compact onClick={() => setPopOpen((v) => !v)}>Popover</Button>
              <Popover open={popOpen}>
                <ContextMenu
                  items={[
                    { id: 'edit', label: 'Edit habit', onSelect: () => setPopOpen(false) },
                    { id: 'skip', label: 'Skip today', onSelect: () => setPopOpen(false) },
                    { id: 'trash', label: 'Move to Recycle Bin', danger: true, dividerBefore: true, onSelect: () => setPopOpen(false) },
                  ]}
                />
              </Popover>
            </div>
            <HourglassLoader message="Please wait..." />
            <Skeleton height={18} width="80%" />
            <BalloonToast
              title="Moved to Recycle Bin"
              message="Drink Water will be kept for 30 days."
              actionLabel="Undo"
              onAction={() => {}}
              onDismiss={() => {}}
            />
          </div>
        </Window>
      </div>

      <Window title="EmptyState">
        <EmptyState
          scene="corridor"
          theme={settings.theme}
          title="The hallway is quiet."
          body="No matching records for the current filter."
          actionLabel="Create Habit"
          onAction={() => {}}
        />
      </Window>

      <Dialog
        open={dialogOpen}
        title="Confirm Permanent Delete"
        onClose={() => setDialogOpen(false)}
        footer={
          <>
            <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={() => setDialogOpen(false)}>Delete forever</Button>
          </>
        }
      >
        <p style={{ margin: 0, fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-md)' }}>
          This removes the habit and its local archive entry permanently.
        </p>
      </Dialog>

      <BottomSheet open={sheetOpen} title="Day Inspector" onClose={() => setSheetOpen(false)}>
        <ListRow title="Morning Protocol" subtitle="3 / 3 items complete" trailing={<Badge tone="success">Done</Badge>} />
      </BottomSheet>
    </div>
  );
};
