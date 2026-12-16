import { PREFAB_ICONS, readIcon } from '../../ui/icons';
import { IconPicker } from '../../ui/IconPicker';
import { useSQLiteContext } from 'expo-sqlite';
import { Fragment, useState } from 'react';
import { View } from 'react-native';
import { addCustomField, deleteField, listFields, renameField, setFieldEnabled, setFieldIcon } from '../../db/repo';
import { changed, useQuery } from '../../db/store';
import { Divider, IconButton, Input, Line, Section, Toggle } from '../../ui/kit';
import { EditableRow, PrefScreen } from '../../ui/prefs';
import { dialog } from '../../ui/dialog';

export default function FieldsScreen() {
  const db = useSQLiteContext();
  const fields = useQuery(listFields);
  const [newField, setNewField] = useState('');
  const [iconFor, setIconFor] = useState<string | null>(null);

  const run = async (work: Promise<unknown>) => {
    await work;
    changed();
  };

  // A name is usable when it is not blank and no field already has it.
  const usable = (label: string) => label !== '' && !(fields ?? []).some((f) => f.label.toLowerCase() === label.toLowerCase());

  const add = () => {
    const label = newField.trim();
    if (!usable(label)) return;
    setNewField('');
    run(addCustomField(db, label));
  };

  const prefabs = (fields ?? []).filter((f) => f.kind === 'prefab');
  const custom = (fields ?? []).filter((f) => f.kind === 'custom');

  return (
    <PrefScreen title="Fields">
      <Section>
        {prefabs.map((f, i) => (
          <Fragment key={f.id}>
            {i > 0 ? <Divider /> : null}
            <Line title={f.label} icon={f.prefabKey ? PREFAB_ICONS[f.prefabKey] : undefined}>
              <Toggle value={f.enabled} onChange={(on) => run(setFieldEnabled(db, f.id, on))} label={f.label} />
            </Line>
          </Fragment>
        ))}
      </Section>

      <Section>
        {custom.map((f) => (
          <Fragment key={f.id}>
            <EditableRow
              value={f.label}
              lead={<IconButton brand faded={!readIcon(f.icon)} icon={readIcon(f.icon) ?? 'plus'} label={`Icon for ${f.label}`} size={36} onPress={() => setIconFor(f.id)} />}
              onRename={(name) => run(renameField(db, f.id, name))}
              onDelete={() =>
                dialog(`Delete "${f.label}"?`, 'What you wrote in this field for every person is deleted too.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: () => run(deleteField(db, f.id)) },
                ])
              }
            />
            <Divider />
          </Fragment>
        ))}
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <Input value={newField} onChangeText={setNewField} placeholder="New field" onSubmitEditing={add} style={{ flex: 1 }} />
          <IconButton icon="plus" label="Add field" disabled={!usable(newField.trim())} onPress={add} />
        </View>
      </Section>
      <IconPicker
        visible={iconFor !== null}
        title="Icon"
        value={readIcon(custom.find((f) => f.id === iconFor)?.icon)}
        onPick={(icon) => iconFor && run(setFieldIcon(db, iconFor, icon))}
        onClose={() => setIconFor(null)}
      />
    </PrefScreen>
  );
}
