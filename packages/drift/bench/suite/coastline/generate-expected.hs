{-# LANGUAGE OverloadedStrings #-}

-- Generate expected OSC output for Coastline benchmark
-- This script executes the TidalCycles pattern and captures OSC messages

module Main where

import Sound.Tidal.Context
import Sound.OSC.FD as O
import Data.Aeson
import Data.Aeson.Encode.Pretty
import qualified Data.ByteString.Lazy as BL
import qualified Data.Text as T
import Data.Time.Clock.POSIX
import Control.Concurrent
import System.IO

-- Custom OSC target that captures messages instead of sending
data CapturedMessage = CapturedMessage
  { msgCycle :: Double
  , msgTime :: Double
  , msgDelta :: Double
  , msgParams :: [(String, Value)]
  } deriving (Show)

instance ToJSON CapturedMessage where
  toJSON (CapturedMessage cycle time delta params) =
    object $ 
      [ "cycle" .= cycle
      , "time" .= time
      , "delta" .= delta
      ] ++ map (\(k, v) -> T.pack k .= v) params

-- Capture OSC messages from a pattern
capturePattern :: Pattern ControlMap -> Arc -> [CapturedMessage]
capturePattern pat arc = 
  let events = query pat arc
  in map eventToMessage events
  where
    eventToMessage :: Event ControlMap -> CapturedMessage
    eventToMessage e =
      let whole = wholeOrPart e
          part' = part e
          cyclePos = fst whole
          delta' = snd whole - fst whole
          params' = extractParams (value e)
      in CapturedMessage cyclePos (fst part') delta' params'
    
    extractParams :: ControlMap -> [(String, Value)]
    extractParams cm = 
      [ (k, valueToJSON v) | (k, v) <- Map.toList cm ]
    
    valueToJSON :: Value -> Value
    valueToJSON (VS s) = toJSON s
    valueToJSON (VF f) = toJSON f
    valueToJSON (VI i) = toJSON i
    valueToJSON (VR r) = toJSON (fromRational r :: Double)
    valueToJSON (VB b) = toJSON b
    valueToJSON (VX xs) = toJSON $ map valueToJSON xs
    valueToJSON _ = Null

-- The Coastline pattern
coastlinePattern :: Pattern ControlMap
coastlinePattern = 
  let chords = chord "<Bbm9 Fm9>/4" # dict "ireal"
  in stack
    [ -- DRUMS stack
      stack
        [ s "bd" # struct "<[x*<1 2> [~@3 x]] x>"
        , s "~ [rim, sd:<2 3>]" # room "<0 .2>"
        , n "[0 <1 3>]*<2!3 4>" # s "hh"
        , s "rd:<1!3 2>*2" # mask "<0 0 1 1>/16" # gain 0.5
        ] # bank "crate"
          # mask (early 0.5 "<[0 1] 1 1 1>/16")
    , -- CHORDS
      chords # (|+| (-1)) # voicing # s "gm_epiano1:1"
        # phaser 4 # room 0.5
    , -- BASS
      n "<0!3 1*2>" # set chords # mode "root:g2"
        # voicing # s "gm_acoustic_bass"
    , -- MELODY
      chords # n "[0 <4 3 <2 5>>*2](<3 5>,8)"
        # anchor "D5" # voicing
        # segment 4 # clip (rand # range 0.4 0.8)
        # room 0.75 # shape 0.3 # delay 0.25
        # fm (sine # range 3 8 # slow 8)
        # lpf (sine # range 500 1000 # slow 8) # lpq 5
        # rarely (ply 2) # chunk 4 (fast 2)
        # gain (perlin # range 0.6 0.9)
        # mask "<0 1 1 0>/16"
    ] # late "[0 .01]*4" # late "[0 .01]*2" # size 4

main :: IO ()
main = do
  putStrLn "Generating expected OSC output for Coastline..."
  
  -- Set CPS
  let cps = 0.75
  let cycleLength = 1.0
  
  -- Capture cycles 0-3 and 8-11 for parity checks
  let cycles = [0..3] ++ [8..11]
  let messages = concat 
        [ capturePattern coastlinePattern (Arc (fromIntegral c * cycleLength) (fromIntegral (c + 1) * cycleLength))
        | c <- cycles
        ]
  
  -- Write to JSON
  let json = encodePretty messages
  BL.writeFile "expected-osc.json" json
  
  putStrLn $ "Generated " ++ show (length messages) ++ " OSC messages"
  putStrLn "Output written to expected-osc.json"
