// Generated from data/requests.csv (the sample file): the 6 most reported problems per borough.
// Department = the one that handled most of those rows. Counts are rows in the sample.
export interface TopProblem {raw: string; agency: string; count: number}

export const TOP_PROBLEMS: Record<string, TopProblem[]> = {
  "QUEENS": [
    {
      "raw": "Illegal Parking",
      "agency": "NYPD",
      "count": 447
    },
    {
      "raw": "Noise - Residential",
      "agency": "NYPD",
      "count": 351
    },
    {
      "raw": "Blocked Driveway",
      "agency": "NYPD",
      "count": 155
    },
    {
      "raw": "Noise - Street/Sidewalk",
      "agency": "NYPD",
      "count": 147
    },
    {
      "raw": "Street Condition",
      "agency": "DOT",
      "count": 78
    },
    {
      "raw": "Abandoned Vehicle",
      "agency": "NYPD",
      "count": 53
    }
  ],
  "MANHATTAN": [
    {
      "raw": "Noise - Street/Sidewalk",
      "agency": "NYPD",
      "count": 189
    },
    {
      "raw": "Noise - Residential",
      "agency": "NYPD",
      "count": 164
    },
    {
      "raw": "Illegal Parking",
      "agency": "NYPD",
      "count": 114
    },
    {
      "raw": "Encampment",
      "agency": "NYPD",
      "count": 100
    },
    {
      "raw": "Homeless Person Assistance",
      "agency": "DHS",
      "count": 92
    },
    {
      "raw": "UNSANITARY CONDITION",
      "agency": "HPD",
      "count": 54
    }
  ],
  "BRONX": [
    {
      "raw": "Noise - Street/Sidewalk",
      "agency": "NYPD",
      "count": 298
    },
    {
      "raw": "Noise - Residential",
      "agency": "NYPD",
      "count": 295
    },
    {
      "raw": "Illegal Parking",
      "agency": "NYPD",
      "count": 264
    },
    {
      "raw": "UNSANITARY CONDITION",
      "agency": "HPD",
      "count": 91
    },
    {
      "raw": "Blocked Driveway",
      "agency": "NYPD",
      "count": 71
    },
    {
      "raw": "Water Maintenance",
      "agency": "DEP",
      "count": 38
    }
  ],
  "STATEN ISLAND": [
    {
      "raw": "Illegal Parking",
      "agency": "NYPD",
      "count": 34
    },
    {
      "raw": "Noise - Residential",
      "agency": "NYPD",
      "count": 33
    },
    {
      "raw": "Missed Collection",
      "agency": "DSNY",
      "count": 29
    },
    {
      "raw": "Damaged Tree",
      "agency": "DPR",
      "count": 15
    },
    {
      "raw": "Blocked Driveway",
      "agency": "NYPD",
      "count": 11
    },
    {
      "raw": "Street Light Condition",
      "agency": "DOT",
      "count": 11
    }
  ],
  "BROOKLYN": [
    {
      "raw": "Illegal Parking",
      "agency": "NYPD",
      "count": 491
    },
    {
      "raw": "Noise - Residential",
      "agency": "NYPD",
      "count": 406
    },
    {
      "raw": "Noise - Street/Sidewalk",
      "agency": "NYPD",
      "count": 189
    },
    {
      "raw": "Blocked Driveway",
      "agency": "NYPD",
      "count": 121
    },
    {
      "raw": "Street Condition",
      "agency": "DOT",
      "count": 94
    },
    {
      "raw": "Noise - Commercial",
      "agency": "NYPD",
      "count": 72
    }
  ]
};
