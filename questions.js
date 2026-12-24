/* Ready-made question sets. Each one is added to your list once; edit or delete them freely in the control panel.
   "note" is only shown on the control panel. */
"use strict";
window.PACKS = [
  { id: "pack-wild-1", name: "Wild Facts", q: [
    ["The Statue of Liberty's sandals would be what US women's shoe size?", 879, "num", "", "Playful estimate from her 25-foot sandal, repeated by park rangers"],
    ["How many bones are in a giraffe's neck?", 7, "num", "", "Same number as a human"],
    ["In what year was the first text message sent?", 1992, "year", "", "It said \"Merry Christmas\", December 3, 1992"],
    ["How many rooms are in the White House residence?", 132, "num", "", "WhiteHouse.gov and the White House Historical Association"],
    ["What percent of the Earth's surface is covered by water?", 71, "pct", "", "US Geological Survey"],
    ["What did the first commercial handheld cell phone cost when it went on sale in the 1980s?", 3995, "money", "", "Motorola DynaTAC 8000X"],
    ["How tall is each letter of the Hollywood Sign?", 45, "num", "feet", "Hollywood Sign Trust"],
    ["What do all the letter tiles in a standard English Scrabble set add up to in points?", 187, "num", "points", "100 tiles, two of them blank"],
    ["How many Earth days does it take Venus to spin around once?", 243, "num", "days", "NASA"],
    ["In what year did the Barbie doll make her debut?", 1959, "year", "", "New York Toy Fair, March 1959"],
    ["How long is the Golden Gate Bridge, including its approaches?", 8981, "num", "feet", "Golden Gate Bridge District"],
    ["How many hot dogs and buns did Joey Chestnut eat in 10 minutes to set his 2021 Nathan's contest record?", 76, "num", "", "July 4, 2021"],
    ["How many words are in the original US Constitution, including the signatures?", 4543, "num", "words", "National Archives"],
    ["How many dots are on a full set of double-six dominoes?", 168, "num", "dots", "28 tiles"],
    ["How many different ways can you combine six standard 2-by-4 LEGO bricks of the same color?", 915103765, "num", "", "Calculated by mathematician Søren Eilers"]
  ] },
  { id: "pack-big-1", name: "Big Numbers", q: [
    ["How many hours are in a regular, non-leap year?", 8760, "num", "hours", "24 x 365"],
    ["In what year was sliced bread first sold?", 1928, "year", "", "Chillicothe, Missouri"],
    ["How tall is each president's head on Mount Rushmore?", 60, "num", "feet", "National Park Service"],
    ["How many steps are there from the street to the 102nd floor of the Empire State Building?", 1860, "num", "steps", "Empire State Building fact sheet"],
    ["What percent of a watermelon is water?", 92, "pct", "", "Usually quoted as 92%"],
    ["How many yards are in a marathon?", 46145, "num", "yards", "26 miles, 385 yards"],
    ["How long was the very first video uploaded to YouTube?", 19, "num", "seconds", "\"Me at the zoo\", April 2005"],
    ["In what year did Crayola crayons first go on sale?", 1903, "year", "", "A box of eight cost a nickel"],
    ["How long is the Grand Canyon, measured along the Colorado River?", 277, "num", "miles", "National Park Service"],
    ["How many time zones does Russia have?", 11, "num", "", "The most in one unbroken stretch of land"],
    ["How long was the Titanic, in whole feet?", 882, "num", "feet", "882 feet 9 inches"],
    ["How tall was Robert Wadlow, the tallest man ever recorded, in whole inches?", 107, "num", "inches", "8 feet 11.1 inches, Guinness World Records"],
    ["How tall is Mount Everest?", 29032, "num", "feet", "2020 survey by China and Nepal"],
    ["How tall is the Burj Khalifa, the world's tallest building, to the nearest foot?", 2717, "num", "feet", "828 meters"],
    ["On average, how far away is the Moon?", 238855, "num", "miles", "NASA"]
  ] },
  { id: "pack-couples-1", name: "Couples Edition", q: [
    ["In a survey of 2,000 people in relationships, what percent said they regularly have a hard time agreeing on where to eat?", 37, "pct", "", "2017 US survey of 2,000 people in committed relationships"],
    ["The average person sleeps with how many pillows? Double it for a couple. Decimals count!", 4.4, "num", "pillows", "2.2 each, National Sleep Foundation Bedroom Poll"],
    ["According to a 2020 survey, how many times a year does the average couple argue about where to order dinner?", 156, "num", "times", "OnePoll for Panera Bread. That's three times a week"],
    ["What percent of US adults sometimes sleep in a separate bed or room because of their partner?", 31, "pct", "", "American Academy of Sleep Medicine, 2025"],
    ["What was the average cost of a US wedding in 2025, not counting the ring?", 34200, "money", "", "The Knot 2026 Real Weddings Study"],
    ["How many guests were at the average US wedding in 2025?", 117, "num", "guests", "The Knot 2026 Real Weddings Study"],
    ["Of straight US couples who got together in 2017, what percent met online?", 39, "pct", "", "Stanford's How Couples Meet and Stay Together survey"],
    ["What is the median age for American men getting married for the first time? Decimals count!", 30.8, "num", "years old", "US Census Bureau, 2025. For women it's 28.4"],
    ["How many minutes does the average couple spend deciding where to order dinner?", 17, "num", "minutes", "OnePoll for Panera Bread, 2020"],
    ["What percent of married Americans say sharing chores is very important to a successful marriage?", 56, "pct", "", "Pew Research Center"],
    ["How much did the average shopper plan to spend on Valentine's Day in 2026, to the nearest dollar?", 200, "money", "", "$199.78, National Retail Federation"],
    ["What percent of Americans say sharing one bed is their ideal sleeping setup with a partner?", 66, "pct", "", "YouGov, more than 12,000 US adults"],
    ["How many full hours did the longest kiss on record last?", 58, "num", "hours", "58 hours 35 minutes, Thailand, 2013, Guinness World Records"],
    ["How many full years did the longest marriage ever recorded last?", 88, "num", "years", "David and Sarah Hiller, 1809 to 1898, Guinness World Records"],
    ["About how many bacteria are swapped in one 10-second French kiss?", 80000000, "num", "", "Published in the journal Microbiome, 2014"]
  ] }
];
/* Clean code names: 40 x 40 combinations, so 100 players never share one */
window.CODE_A = "Turbo,Velvet,Cosmic,Midnight,Electric,Golden,Silent,Sneaky,Fearless,Atomic,Lucky,Rapid,Mellow,Mighty,Neon,Stellar,Crimson,Jazzy,Rogue,Frosty,Clever,Dizzy,Blazing,Royal,Smooth,Thunder,Hidden,Zesty,Bold,Lunar,Rusty,Swift,Wild,Groovy,Iron,Solar,Witty,Phantom,Copper,Daring".split(",");
window.CODE_B = "Falcon,Otter,Waffle,Panther,Comet,Pickle,Moose,Yeti,Raven,Badger,Taco,Cobra,Penguin,Maverick,Walrus,Pretzel,Jaguar,Llama,Rocket,Bison,Noodle,Fox,Gecko,Kraken,Muffin,Lynx,Hawk,Sloth,Tiger,Biscuit,Wolf,Lobster,Puffin,Nacho,Viper,Raccoon,Dragon,Mango,Shark,Beaver".split(",");
