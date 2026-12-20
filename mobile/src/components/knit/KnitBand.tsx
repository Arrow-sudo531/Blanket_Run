import { useEffect, useMemo, useRef, useState } from 'react'
import { AccessibilityInfo, Animated, StyleSheet, useWindowDimensions, View } from 'react-native'
import Svg, { Defs, G, Path, Pattern, Rect } from 'react-native-svg'
import { knitQuote, PLAIN, QUOTE_ROWS, QUOTES, rowsBefore, STITCH, STITCHES, stitches, STRIP, YARN } from './chart'

const { bands, quoteAt } = STRIP

const SCALE = 0.5
const REPEAT = STITCHES * STITCH.width
const ROWS = rowsBefore(bands, bands.length)
/** In line with the title above: a whole number of stitches. */
const LEFT = 3 * STITCH.width * SCALE
const MS_PER_STITCH = 800

const QUOTE_HEIGHT = (QUOTE_ROWS + 1) * STITCH.height * SCALE

const still = bands.map((band) => (band.moving ? { rows: band.rows.map((row) => row.replace(/./g, '.')) } : band)).flatMap((band) => band.rows)

/** Whole steps only, so that everything stays part of the knitting. */
const inSteps = (steps: number) => (t: number) => Math.floor(t * steps) / steps

/** Knitted fabric across the screen: a quote, shelters with their lights on, and trucks driving past them. */
export function KnitBand() {
  const { width } = useWindowDimensions()
  const drive = useRef(new Animated.Value(0)).current
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(drive, {
        toValue: REPEAT * SCALE,
        duration: STITCHES * MS_PER_STITCH,
        easing: inSteps(STITCHES),
        useNativeDriver: true,
      }),
    )
    let left = false
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!reduced && !left) loop.start()
    })
    return () => {
      left = true
      loop.stop()
    }
  }, [drive])

  return (
    <View style={styles.band} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none">
      <Fabric rows={still} width={width} plain />
      {bands.map(
        (band, index) =>
          band.moving && (
            <Animated.View
              key={index}
              style={[styles.moving, { top: rowsBefore(bands, index) * STITCH.height * SCALE, transform: [{ translateX: drive }] }]}
            >
              <Fabric rows={band.rows} width={width + REPEAT * SCALE} />
            </Animated.View>
          ),
      )}
      <Quotes />
    </View>
  )
}

/** Knits one quote after another, each unravelling before the next. Without animations, the first one stays. */
function Quotes() {
  const [index, setIndex] = useState(0)
  const height = useRef(new Animated.Value(QUOTE_HEIGHT)).current
  const rows = useMemo(() => knitQuote(QUOTES[index]), [index])
  useEffect(() => {
    // The height cannot use the native driver.
    const knit = (toValue: number, duration: number, delay: number) =>
      Animated.timing(height, { toValue, duration, delay, easing: inSteps(QUOTE_ROWS + 1), useNativeDriver: false })
    const turn = Animated.sequence([knit(0, 0, 0), knit(QUOTE_HEIGHT, 1300, 200), knit(0, 900, 5600)])
    let left = false
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (reduced || left) return
      turn.start(({ finished }) => {
        if (finished) setIndex((index + 1) % QUOTES.length)
      })
    })
    return () => {
      left = true
      turn.stop()
    }
  }, [height, index])
  return (
    <Animated.View style={[styles.quote, { height }]}>
      <Fabric rows={rows} width={Math.max(...rows.map((row) => row.length)) * STITCH.width * SCALE} once />
    </Animated.View>
  )
}

interface FabricProps {
  rows: string[]
  width: number
  /** With plain knitting behind the pattern. */
  plain?: boolean
  /** The pattern does not repeat. */
  once?: boolean
}

function Fabric({ rows, width, plain = false, once = false }: FabricProps) {
  const yarns = useMemo(() => Object.entries(YARN).map(([yarn, color]) => ({ color, path: stitches(rows, yarn) })), [rows])
  // A stitch reaches into the row below.
  const height = (rows.length + (plain ? 0 : 1)) * STITCH.height
  return (
    <Svg width={width} height={height * SCALE}>
      <Defs>
        <Pattern id="plain" width={STITCH.width} height={STITCH.height} patternUnits="userSpaceOnUse">
          <Path d={stitches(['p', 'p'], 'p')} y={-STITCH.height} fill={PLAIN.yarn} />
        </Pattern>
      </Defs>
      <G scale={SCALE}>
        {plain && <Rect width={width / SCALE} height={height} fill={PLAIN.gap} />}
        {plain && <Rect width={width / SCALE} height={height} fill="url(#plain)" />}
        {Array.from({ length: once ? 1 : Math.ceil(width / SCALE / REPEAT) }, (_, repeat) => (
          <G key={repeat} x={repeat * REPEAT}>
            {yarns.map(({ color, path }) => path && <Path key={color} d={path} fill={color} />)}
          </G>
        ))}
      </G>
    </Svg>
  )
}

const styles = StyleSheet.create({
  band: { height: ROWS * STITCH.height * SCALE, backgroundColor: PLAIN.gap, overflow: 'hidden' },
  quote: { position: 'absolute', top: quoteAt * STITCH.height * SCALE, left: LEFT, overflow: 'hidden' },
  moving: { position: 'absolute', left: -REPEAT * SCALE },
})
