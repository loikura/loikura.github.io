// Original 412x344 dsh-dafeiyu frames; release 0.1.23.
export default {
  "width": 412,
  "height": 344,
  "columns": 8,
  "chunkFrames": 48,
  "clips": {
    "idle": {
      "count": 241,
      "frameMs": 42,
      "loop": true
    },
    "idle_stretch": {
      "count": 241,
      "frameMs": 42,
      "loop": false
    },
    "idle_yawn": {
      "count": 241,
      "frameMs": 42,
      "loop": false
    },
    "eat_token": {
      "count": 241,
      "frameMs": 42,
      "loop": false
    },
    "head_pat": {
      "count": 241,
      "frameMs": 42,
      "loop": false
    },
    "poke": {
      "count": 241,
      "frameMs": 42,
      "loop": false
    },
    "tail": {
      "count": 241,
      "frameMs": 42,
      "loop": false
    },
    "dragging": {
      "count": 144,
      "frameMs": 42,
      "loop": true
    },
    "dragging_release": {
      "count": 49,
      "frameMs": 42,
      "loop": false
    }
  },
  "microClips": [
    "idle_stretch",
    "idle_yawn",
    "eat_token"
  ],
  "idleRanges": {
    "quiet": [
      45000,
      90000
    ],
    "normal": [
      25000,
      45000
    ],
    "lively": [
      12000,
      22000
    ]
  },
  "interactionCooldown": 1200
};
