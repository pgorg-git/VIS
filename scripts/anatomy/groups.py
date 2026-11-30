# (view f/b, x, y in the figure box 0..1, muscle group) – the area containing the point gets the group.
# Checked by hand: build.py also writes review-m.png / review-f.png (one colour per group, not committed).
GROUPS_M = [
    # ('f', 0.498, 0.056, None),  # 4279 px – not a muscle?
    ('f', 0.317, 0.145, 'Nacken'),  # 690 px
    ('f', 0.683, 0.145, 'Nacken'),  # 689 px
    ('f', 0.392, 0.151, 'Nacken'),  # 302 px
    ('f', 0.608, 0.151, 'Nacken'),  # 285 px
    ('f', 0.502, 0.16, 'Nacken'),  # 1458 px
    ('f', 0.189, 0.165, 'Schultern'),  # 64 px
    ('f', 0.808, 0.165, 'Schultern'),  # 63 px
    ('f', 0.423, 0.166, 'Nacken'),  # 96 px
    ('f', 0.577, 0.166, 'Nacken'),  # 93 px
    ('f', 0.313, 0.172, 'Schultern'),  # 138 px
    ('f', 0.683, 0.172, 'Schultern'),  # 136 px
    # ('f', 0.449, 0.177, None),  # 63 px – not a muscle?
    ('f', 0.162, 0.204, 'Schultern'),  # 2026 px
    ('f', 0.834, 0.204, 'Schultern'),  # 1993 px
    ('f', 0.366, 0.221, 'Brust'),  # 3699 px
    ('f', 0.634, 0.221, 'Brust'),  # 3629 px
    ('f', 0.064, 0.263, 'Trizeps'),  # 245 px
    ('f', 0.936, 0.263, 'Trizeps'),  # 261 px
    ('f', 0.438, 0.277, 'Bauch'),  # 497 px
    ('f', 0.562, 0.277, 'Bauch'),  # 492 px
    ('f', 0.079, 0.282, 'Bizeps'),  # 69 px
    ('f', 0.921, 0.283, 'Bizeps'),  # 67 px
    ('f', 0.158, 0.286, 'Bizeps'),  # 2089 px
    ('f', 0.842, 0.286, 'Bizeps'),  # 2097 px
    ('f', 0.502, 0.287, 'Bauch'),  # 67 px
    ('f', 0.366, 0.298, 'Bauch'),  # 276 px
    ('f', 0.34, 0.299, 'Bauch'),  # 108 px
    ('f', 0.645, 0.299, 'Bauch'),  # 373 px
    ('f', 0.691, 0.306, 'Bauch'),  # 330 px
    ('f', 0.438, 0.31, 'Bauch'),  # 553 px
    ('f', 0.562, 0.31, 'Bauch'),  # 537 px
    ('f', 0.309, 0.314, 'Bauch'),  # 437 px
    ('f', 0.336, 0.318, 'Bauch'),  # 100 px
    ('f', 0.66, 0.319, 'Bauch'),  # 99 px
    ('f', 0.502, 0.323, 'Bauch'),  # 62 px
    ('f', 0.438, 0.342, 'Bauch'),  # 530 px
    ('f', 0.562, 0.342, 'Bauch'),  # 530 px
    ('f', 0.151, 0.347, 'Unterarme'),  # 117 px
    ('f', 0.849, 0.349, 'Unterarme'),  # 121 px
    ('f', 0.502, 0.358, 'Bauch'),  # 77 px
    ('f', 0.343, 0.362, 'Bauch'),  # 211 px
    ('f', 0.649, 0.363, 'Bauch'),  # 281 px
    ('f', 0.079, 0.373, 'Unterarme'),  # 1466 px
    ('f', 0.921, 0.373, 'Unterarme'),  # 1484 px
    ('f', 0.155, 0.378, 'Unterarme'),  # 191 px
    ('f', 0.845, 0.378, 'Unterarme'),  # 196 px
    ('f', 0.328, 0.394, 'Bauch'),  # 531 px
    ('f', 0.672, 0.394, 'Bauch'),  # 535 px
    ('f', 0.445, 0.401, 'Bauch'),  # 1407 px
    ('f', 0.555, 0.401, 'Bauch'),  # 1420 px
    ('f', 0.955, 0.412, 'Unterarme'),  # 637 px
    ('f', 0.045, 0.413, 'Unterarme'),  # 627 px
    ('f', 0.721, 0.452, 'Beine'),  # 273 px
    ('f', 0.275, 0.453, 'Beine'),  # 283 px
    ('f', 0.502, 0.458, 'Bauch'),  # 2155 px
    # ('f', 0.06, 0.489, None),  # 1085 px – not a muscle?
    # ('f', 0.94, 0.489, None),  # 1097 px – not a muscle?
    ('f', 0.377, 0.503, 'Beine'),  # 1214 px
    ('f', 0.623, 0.504, 'Beine'),  # 1228 px
    ('f', 0.434, 0.508, 'Beine'),  # 853 px
    ('f', 0.566, 0.508, 'Beine'),  # 889 px
    ('f', 0.302, 0.544, 'Beine'),  # 2812 px
    ('f', 0.698, 0.544, 'Beine'),  # 2780 px
    ('f', 0.238, 0.618, 'Beine'),  # 1314 px
    ('f', 0.762, 0.619, 'Beine'),  # 1291 px
    ('f', 0.381, 0.625, 'Beine'),  # 1858 px
    ('f', 0.619, 0.625, 'Beine'),  # 1918 px
    ('f', 0.649, 0.773, 'Waden'),  # 1321 px
    ('f', 0.347, 0.775, 'Waden'),  # 1280 px
    ('f', 0.226, 0.786, 'Waden'),  # 1242 px
    ('f', 0.774, 0.786, 'Waden'),  # 1305 px
    # ('f', 0.26, 0.839, None),  # 4823 px – not a muscle?
    # ('f', 0.736, 0.84, None),  # 4856 px – not a muscle?
    ('f', 0.306, 0.843, 'Waden'),  # 346 px
    ('f', 0.691, 0.843, 'Waden'),  # 347 px
    # ('b', 0.502, 0.069, None),  # 4651 px – not a muscle?
    ('b', 0.618, 0.139, 'Nacken'),  # 1797 px
    ('b', 0.382, 0.14, 'Nacken'),  # 1777 px
    ('b', 0.27, 0.186, 'Schultern'),  # 92 px
    ('b', 0.734, 0.186, 'Schultern'),  # 99 px
    ('b', 0.846, 0.206, 'Schultern'),  # 1718 px
    ('b', 0.161, 0.208, 'Schultern'),  # 1700 px
    ('b', 0.685, 0.212, 'Rücken'),  # 877 px
    ('b', 0.315, 0.213, 'Rücken'),  # 882 px
    ('b', 0.427, 0.23, 'Rücken'),  # 3199 px
    ('b', 0.577, 0.23, 'Rücken'),  # 3186 px
    ('b', 0.273, 0.243, 'Rücken'),  # 402 px
    ('b', 0.727, 0.243, 'Rücken'),  # 407 px
    ('b', 0.15, 0.282, 'Trizeps'),  # 2182 px
    ('b', 0.85, 0.282, 'Trizeps'),  # 2197 px
    ('b', 0.861, 0.318, 'Trizeps'),  # 279 px
    ('b', 0.378, 0.321, 'Rücken'),  # 3220 px
    ('b', 0.625, 0.321, 'Rücken'),  # 3210 px
    ('b', 0.135, 0.329, 'Trizeps'),  # 348 px
    ('b', 0.049, 0.341, 'Unterarme'),  # 277 px
    ('b', 0.951, 0.341, 'Unterarme'),  # 275 px
    ('b', 0.146, 0.354, 'Unterarme'),  # 233 px
    ('b', 0.858, 0.356, 'Unterarme'),  # 230 px
    ('b', 0.348, 0.372, 'Rücken'),  # 517 px
    ('b', 0.652, 0.372, 'Rücken'),  # 521 px
    ('b', 0.963, 0.379, 'Unterarme'),  # 467 px
    ('b', 0.041, 0.38, 'Unterarme'),  # 492 px
    ('b', 0.322, 0.403, 'Bauch'),  # 390 px
    ('b', 0.678, 0.403, 'Bauch'),  # 387 px
    ('b', 0.873, 0.408, 'Unterarme'),  # 487 px
    ('b', 0.131, 0.41, 'Unterarme'),  # 506 px
    ('b', 0.502, 0.411, 'Rücken'),  # 2311 px
    ('b', 0.94, 0.422, 'Unterarme'),  # 999 px
    ('b', 0.337, 0.441, 'Beine'),  # 976 px
    ('b', 0.663, 0.441, 'Beine'),  # 1002 px
    ('b', 0.064, 0.461, 'Unterarme'),  # 1915 px
    ('b', 0.393, 0.497, 'Beine'),  # 2988 px
    ('b', 0.607, 0.497, 'Beine'),  # 2974 px
    # ('b', 0.936, 0.504, None),  # 916 px – not a muscle?
    ('b', 0.251, 0.538, 'Beine'),  # 1168 px
    ('b', 0.749, 0.538, 'Beine'),  # 1213 px
    ('b', 0.442, 0.573, 'Beine'),  # 830 px
    ('b', 0.558, 0.573, 'Beine'),  # 817 px
    ('b', 0.281, 0.62, 'Beine'),  # 2489 px
    ('b', 0.719, 0.621, 'Beine'),  # 2520 px
    ('b', 0.367, 0.639, 'Beine'),  # 1875 px
    ('b', 0.633, 0.639, 'Beine'),  # 1856 px
    ('b', 0.416, 0.656, 'Beine'),  # 384 px
    ('b', 0.584, 0.656, 'Beine'),  # 380 px
    # ('b', 0.311, 0.702, None),  # 462 px – not a muscle?
    # ('b', 0.689, 0.702, None),  # 464 px – not a muscle?
    ('b', 0.262, 0.77, 'Waden'),  # 1565 px
    ('b', 0.742, 0.77, 'Waden'),  # 1571 px
    ('b', 0.345, 0.788, 'Waden'),  # 1802 px
    ('b', 0.659, 0.788, 'Waden'),  # 1817 px
    ('b', 0.213, 0.827, 'Waden'),  # 504 px
    ('b', 0.79, 0.832, 'Waden'),  # 507 px
    # ('b', 0.258, 0.938, None),  # 3016 px – not a muscle?
    # ('b', 0.745, 0.938, None),  # 2988 px – not a muscle?
]
GROUPS_F = [
    # ('f', 0.496, 0.056) area 1: not a muscle (head, hands, feet, knees, sternum)
    ('f', 0.5, 0.142, 'Nacken'),  # area 11
    ('f', 0.353, 0.157, 'Nacken'),  # area 14
    ('f', 0.647, 0.157, 'Nacken'),  # area 13
    ('f', 0.421, 0.163, 'Nacken'),  # area 16
    ('f', 0.579, 0.163, 'Nacken'),  # area 15
    ('f', 0.19, 0.201, 'Schultern'),  # area 25
    ('f', 0.385, 0.202, 'Brust'),  # area 22
    ('f', 0.611, 0.202, 'Brust'),  # area 24
    ('f', 0.81, 0.202, 'Schultern'),  # area 27
    ('f', 0.365, 0.251, 'Brust'),  # area 41
    ('f', 0.635, 0.251, 'Brust'),  # area 42
    # ('f', 0.5, 0.267) area 58: not a muscle (head, hands, feet, knees, sternum)
    ('f', 0.885, 0.271, 'Bizeps'),  # area 57
    ('f', 0.111, 0.272, 'Bizeps'),  # area 54
    ('f', 0.171, 0.282, 'Bizeps'),  # area 39
    ('f', 0.222, 0.282, 'Trizeps'),  # area 48
    ('f', 0.778, 0.282, 'Trizeps'),  # area 49
    ('f', 0.829, 0.283, 'Bizeps'),  # area 44
    ('f', 0.294, 0.287, 'Bauch'),  # area 65
    ('f', 0.706, 0.287, 'Bauch'),  # area 64
    ('f', 0.444, 0.291, 'Bauch'),  # area 66
    ('f', 0.556, 0.291, 'Bauch'),  # area 63
    ('f', 0.353, 0.295, 'Bauch'),  # area 67
    ('f', 0.647, 0.295, 'Bauch'),  # area 68
    ('f', 0.337, 0.309, 'Bauch'),  # area 71
    ('f', 0.659, 0.309, 'Bauch'),  # area 72
    ('f', 0.444, 0.32, 'Bauch'),  # area 78
    ('f', 0.556, 0.32, 'Bauch'),  # area 79
    ('f', 0.651, 0.328, 'Bauch'),  # area 83
    ('f', 0.353, 0.329, 'Bauch'),  # area 82
    ('f', 0.357, 0.351, 'Bauch'),  # area 88
    ('f', 0.643, 0.351, 'Bauch'),  # area 90
    ('f', 0.448, 0.355, 'Bauch'),  # area 100
    ('f', 0.552, 0.355, 'Bauch'),  # area 101
    ('f', 0.048, 0.385, 'Unterarme'),  # area 106
    ('f', 0.849, 0.386, 'Unterarme'),  # area 95
    ('f', 0.151, 0.388, 'Unterarme'),  # area 94
    ('f', 0.952, 0.388, 'Unterarme'),  # area 107
    ('f', 0.456, 0.41, 'Bauch'),  # area 125
    ('f', 0.544, 0.41, 'Bauch'),  # area 126
    ('f', 0.278, 0.424, 'Beine'),  # area 130
    ('f', 0.722, 0.424, 'Beine'),  # area 131
    ('f', 0.583, 0.432, 'Bauch'),  # area 117
    ('f', 0.075, 0.434, 'Unterarme'),  # area 84
    ('f', 0.925, 0.436, 'Unterarme'),  # area 85
    ('f', 0.226, 0.453, 'Beine'),  # area 142
    ('f', 0.774, 0.453, 'Beine'),  # area 143
    ('f', 0.385, 0.49, 'Beine'),  # area 140
    ('f', 0.619, 0.49, 'Beine'),  # area 141
    ('f', 0.302, 0.552, 'Beine'),  # area 147
    ('f', 0.698, 0.552, 'Beine'),  # area 148
    ('f', 0.44, 0.591, 'Beine'),  # area 160
    ('f', 0.563, 0.591, 'Beine'),  # area 159
    ('f', 0.25, 0.608, 'Beine'),  # area 169
    ('f', 0.75, 0.608, 'Beine'),  # area 170
    # ('f', 0.377, 0.677) area 195: not a muscle (head, hands, feet, knees, sternum)
    # ('f', 0.627, 0.677) area 194: not a muscle (head, hands, feet, knees, sternum)
    # ('f', 0.409, 0.701) area 198: not a muscle (head, hands, feet, knees, sternum)
    # ('f', 0.591, 0.703) area 199: not a muscle (head, hands, feet, knees, sternum)
    ('f', 0.421, 0.762, 'Waden'),  # area 222
    ('f', 0.583, 0.764, 'Waden'),  # area 223
    ('f', 0.258, 0.786, 'Waden'),  # area 220
    ('f', 0.742, 0.788, 'Waden'),  # area 221
    ('f', 0.448, 0.789, 'Waden'),  # area 226
    ('f', 0.333, 0.846, 'Waden'),  # area 215
    ('f', 0.409, 0.846, 'Waden'),  # area 228
    ('f', 0.667, 0.847, 'Waden'),  # area 216
    ('f', 0.595, 0.849, 'Waden'),  # area 229
    # ('b', 0.496, 0.049) area 2: not a muscle (head, hands, feet, knees, sternum)
    ('b', 0.564, 0.116, 'Nacken'),  # area 10
    ('b', 0.432, 0.117, 'Nacken'),  # area 9
    ('b', 0.428, 0.146, 'Nacken'),  # area 3
    ('b', 0.576, 0.146, 'Nacken'),  # area 5
    ('b', 0.228, 0.168, 'Schultern'),  # area 18
    ('b', 0.776, 0.168, 'Schultern'),  # area 19
    ('b', 0.5, 0.174, 'Nacken'),  # area 17
    ('b', 0.164, 0.202, 'Schultern'),  # area 28
    ('b', 0.836, 0.202, 'Schultern'),  # area 31
    ('b', 0.276, 0.218, 'Rücken'),  # area 34
    ('b', 0.728, 0.218, 'Rücken'),  # area 35
    ('b', 0.416, 0.224, 'Rücken'),  # area 29
    ('b', 0.588, 0.224, 'Rücken'),  # area 30
    ('b', 0.168, 0.278, 'Trizeps'),  # area 45
    ('b', 0.832, 0.278, 'Trizeps'),  # area 46
    ('b', 0.368, 0.303, 'Rücken'),  # area 55
    ('b', 0.64, 0.303, 'Rücken'),  # area 56
    ('b', 0.864, 0.336, 'Trizeps'),  # area 77
    ('b', 0.136, 0.338, 'Trizeps'),  # area 75
    ('b', 0.512, 0.372, 'Rücken'),  # area 76
    ('b', 0.348, 0.377, 'Rücken'),  # area 111
    ('b', 0.66, 0.378, 'Rücken'),  # area 114
    ('b', 0.064, 0.398, 'Unterarme'),  # area 86
    ('b', 0.94, 0.398, 'Unterarme'),  # area 87
    ('b', 0.688, 0.419, 'Beine'),  # area 129
    ('b', 0.32, 0.421, 'Beine'),  # area 128
    ('b', 0.936, 0.459, 'Unterarme'),  # area 119
    ('b', 0.064, 0.461, 'Unterarme'),  # area 118
    ('b', 0.384, 0.466, 'Beine'),  # area 137
    ('b', 0.62, 0.466, 'Beine'),  # area 138
    ('b', 0.284, 0.566, 'Beine'),  # area 150
    ('b', 0.724, 0.567, 'Beine'),  # area 151
    ('b', 0.588, 0.581, 'Beine'),  # area 164
    ('b', 0.42, 0.582, 'Beine'),  # area 165
    # ('b', 0.34, 0.669) area 193: not a muscle (head, hands, feet, knees, sternum)
    # ('b', 0.672, 0.669) area 192: not a muscle (head, hands, feet, knees, sternum)
    # ('b', 0.364, 0.684) area 206: not a muscle (head, hands, feet, knees, sternum)
    # ('b', 0.648, 0.684) area 207: not a muscle (head, hands, feet, knees, sternum)
    ('b', 0.292, 0.756, 'Waden'),  # area 208
    ('b', 0.72, 0.756, 'Waden'),  # area 209
    ('b', 0.396, 0.761, 'Waden'),  # area 217
    ('b', 0.616, 0.761, 'Waden'),  # area 218
    ('b', 0.4, 0.857, 'Waden'),  # area 230
    ('b', 0.616, 0.857, 'Waden'),  # area 231
    ('b', 0.328, 0.913, 'Waden'),  # area 224
    ('b', 0.688, 0.915, 'Waden'),  # area 225
]

# areas that run on past the muscle (no line in the drawing) are cut off here:
# (view, group, y limit in the figure box 0..1) – nothing of that group below it
CLIP_M = [('f', 'Nacken', 0.185)]
CLIP_F = [('f', 'Waden', 0.905), ('b', 'Waden', 0.935), ('f', 'Unterarme', 0.49), ('b', 'Unterarme', 0.49)]
