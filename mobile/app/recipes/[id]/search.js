import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../../components/Text';
import { Toggle } from '../../../components/Toggle';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Button } from '../../../components/Button';
import { Card } from '../../../components/Card';
import { ChoiceChips } from '../../../components/ChoiceChips';
import { Notice } from '../../../components/Notice';
import { OptionList } from '../../../components/OptionList';
import { Screen } from '../../../components/Screen';
import { SectionHeading } from '../../../components/SectionHeading';
import { TextField } from '../../../components/TextField';
import { useBackend, useLastSearch } from '../../../context/AppProvider';
import { useDeviceLocation } from '../../../hooks/useDeviceLocation';
import { lookupZip } from '../../../services/api';
import { describeError } from '../../../utils/errors';
import {
  DEFAULT_SEARCH,
  formatCoordinates,
  parseCoordinates,
  parseZip,
  RADIUS_OPTIONS_MILES,
  SORT_OPTIONS,
  toRouteParams,
} from '../../../utils/search';
import { colors, spacing, type } from '../../../utils/theme';

const RADIUS_CHOICES = RADIUS_OPTIONS_MILES.map((miles) => ({ value: miles, label: `${miles} mi` }));

// Find stores screen: where to search, how far, and how to order the results.
export default function SearchScreen() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { health } = useBackend();
  const [lastSearch, setLastSearch] = useLastSearch();
  const device = useDeviceLocation();

  // Start from the previous search, if there was one this session.
  const start = lastSearch ?? DEFAULT_SEARCH;
  const [location, setLocation] = useState(
    lastSearch ? { latitude: lastSearch.latitude, longitude: lastSearch.longitude, label: lastSearch.locationLabel } : null,
  );
  const [radiusMiles, setRadiusMiles] = useState(start.radiusMiles);
  const [sort, setSort] = useState(start.sort);
  const [includeOptional, setIncludeOptional] = useState(start.includeOptional);

  const [zipText, setZipText] = useState('');
  const [zipError, setZipError] = useState(null);
  const [zipLoading, setZipLoading] = useState(false);

  const [manualOpen, setManualOpen] = useState(false);
  const [latitudeText, setLatitudeText] = useState('');
  const [longitudeText, setLongitudeText] = useState('');
  const [manualError, setManualError] = useState(null);

  const demo = health?.demoLocation ?? null;

  const useDevice = async () => {
    const coordinates = await device.request();
    if (coordinates) setLocation({ ...coordinates, label: 'Your current location' });
  };

  const useZip = async () => {
    if (zipLoading) return;
    const parsed = parseZip(zipText);
    if (parsed.error) {
      setZipError(parsed.error);
      return;
    }

    setZipError(null);
    setZipLoading(true);
    try {
      const found = await lookupZip(parsed.zip);
      setLocation({ latitude: found.latitude, longitude: found.longitude, label: `ZIP ${found.zip}` });
    } catch (error) {
      setZipError(describeError(error).message);
    } finally {
      setZipLoading(false);
    }
  };

  const useManual = () => {
    const coordinates = parseCoordinates(latitudeText, longitudeText);
    if (coordinates.error) {
      setManualError(coordinates.error);
      return;
    }
    setManualError(null);
    setManualOpen(false);
    setLocation({ ...coordinates, label: 'Entered location' });
  };

  const search = () => {
    const settings = { ...location, locationLabel: location.label, radiusMiles, sort, includeOptional };
    setLastSearch(settings);
    router.push({ pathname: '/recipes/[id]/results', params: { id, ...toRouteParams(settings) } });
  };

  return (
    <Screen
      footer={
        <View>
          {!location ? <Text style={styles.footerNote}>Choose a location to search around.</Text> : null}
          <Button label="Search stores" onPress={search} disabled={!location} testID="run-search" />
        </View>
      }
    >
      <SectionHeading>Location</SectionHeading>
      <Card>
        {location ? (
          <View style={styles.current} testID="current-location">
            <Text style={styles.currentLabel}>{location.label}</Text>
            <Text style={styles.currentDetail}>{formatCoordinates(location)}</Text>
          </View>
        ) : (
          <Text style={styles.currentDetail} testID="current-location">
            No location chosen yet.
          </Text>
        )}

        {device.message ? (
          <Notice tone="warning" testID="location-problem">
            {device.message}
          </Notice>
        ) : null}

        <View style={styles.choice}>
          <TextField
            label="ZIP code"
            value={zipText}
            onChangeText={(value) => {
              setZipText(value);
              if (zipError) setZipError(null);
            }}
            onSubmitEditing={useZip}
            keyboardType="number-pad"
            inputMode="numeric"
            returnKeyType="search"
            maxLength={10}
            placeholder="43215"
            help={demo?.zip ? `The made-up demo stores are around ZIP ${demo.zip}.` : undefined}
            error={zipError}
            style={styles.zipField}
            testID="zip"
          />
          <Button label="Use this ZIP code" variant="secondary" onPress={useZip} loading={zipLoading} testID="use-zip" />
        </View>

        <View style={styles.choice}>
          <Button
            label="Use my current location"
            variant="secondary"
            onPress={useDevice}
            loading={device.status === 'requesting'}
            testID="use-device-location"
          />
          <Text style={styles.help}>Your location is sent only to this app's server to find nearby stores. It is not stored.</Text>
        </View>

        {demo ? (
          <View style={styles.choice}>
            <Button
              label="Use the demo area"
              variant="secondary"
              onPress={() => setLocation({ latitude: demo.latitude, longitude: demo.longitude, label: demo.label })}
              testID="use-demo-location"
            />
            <Text style={styles.help}>The made-up demo stores are all here, so searching anywhere else finds nothing.</Text>
          </View>
        ) : null}

        <View style={styles.choice}>
          {manualOpen ? (
            <View>
              <TextField
                label="Latitude"
                value={latitudeText}
                onChangeText={setLatitudeText}
                keyboardType="numbers-and-punctuation"
                placeholder="39.9612"
                help="Between -90 and 90. North is positive."
                autoCapitalize="none"
                testID="latitude"
              />
              <TextField
                label="Longitude"
                value={longitudeText}
                onChangeText={setLongitudeText}
                keyboardType="numbers-and-punctuation"
                placeholder="-82.9988"
                help="Between -180 and 180. West is negative, so US longitudes start with a minus."
                error={manualError && manualError.startsWith('Longitude') ? manualError : null}
                autoCapitalize="none"
                testID="longitude"
              />
              {manualError && !manualError.startsWith('Longitude') ? (
                <Notice tone="danger" testID="manual-error">
                  {manualError}
                </Notice>
              ) : null}
              <Button label="Use these coordinates" variant="secondary" onPress={useManual} testID="use-manual-location" />
            </View>
          ) : (
            <Button label="Enter coordinates instead" variant="quiet" compact onPress={() => setManualOpen(true)} testID="open-manual" />
          )}
        </View>
      </Card>

      <SectionHeading>Distance</SectionHeading>
      <ChoiceChips label="Search distance" options={RADIUS_CHOICES} value={radiusMiles} onChange={setRadiusMiles} />
      <Text style={styles.help}>Measured in a straight line, so the drive will be somewhat longer.</Text>

      <SectionHeading>Order results by</SectionHeading>
      <OptionList label="Order results by" options={SORT_OPTIONS} value={sort} onChange={setSort} />
      <Text style={styles.help}>Stores that have every ingredient are always listed before stores that are missing some.</Text>

      <View style={styles.switchRow}>
        <View style={styles.switchText}>
          <Text style={styles.switchLabel}>Require optional ingredients</Text>
          <Text style={styles.help}>Off: optional ingredients are priced separately and a store can be complete without them.</Text>
        </View>
        <Toggle value={includeOptional} onValueChange={setIncludeOptional} accessibilityLabel="Require optional ingredients" />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  current: { marginBottom: spacing.sm },
  currentLabel: { fontSize: type.large, color: colors.primary },
  currentDetail: { fontSize: type.body, color: colors.textMuted, marginBottom: spacing.sm },
  choice: { marginTop: spacing.md },
  zipField: { marginBottom: spacing.sm },
  help: { fontSize: type.small, color: colors.textSubtle, marginTop: spacing.xs },
  footerNote: { fontSize: type.small, color: colors.textMuted, marginBottom: spacing.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center', marginTop: spacing.xl },
  switchText: { flex: 1, marginRight: spacing.md },
  switchLabel: { fontSize: type.body, color: colors.text },
});
