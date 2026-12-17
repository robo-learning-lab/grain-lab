# Grain Lab: introduction for 6th grade and up

## The problem

Farmers and food factories sort grains like lentils. Some are good. Some are broken,
mouldy or the wrong colour. People sort them by hand, and it is slow and tiring.
Can a computer with a camera help?

## How a computer "sees"

A computer does not see a lentil the way you do. A picture is a grid of tiny dots
called **pixels**. Each pixel is just three numbers:

- **r** = how much red (0 to 255)
- **g** = how much green (0 to 255)
- **b** = how much blue (0 to 255)

Black paper is close to (0, 0, 0). A light lentil might be (190, 150, 90).
So the computer can tell a lentil from the paper only by **comparing numbers**.

## Two ways to teach a computer

| | Our rules (Lab tab) | A trained model (Objects tab) |
|---|---|---|
| How it learns | We write the rules ourselves | It studied about 118,000 labelled photos |
| What it can find | Whatever our rules describe, like lentils | Only its 80 known things: cup, laptop, person… |
| When it is wrong | We can read our rule and fix it | Hard to know why |

The trained model does not know lentils, because nobody showed it lentil photos.
That is why we write our own rules.

## Train your own model (Teach tab)

1. **Name two things**, for example "cup" and "hand" (later "good lentil" and "bad lentil").
2. **Show examples**: hold each thing in the square and keep the button pressed. Get at least 10 of each. Turn it and move it, so the examples are varied.
3. **Train**: the model stores your examples. Each example is only 16 coloured squares (a 4 × 4 grid of average colours), not a photo.
4. **Test**: show it the thing again. It finds the 5 stored examples closest in colour and they **vote**. "80%" means 4 of 5 agreed.
5. **Fix mistakes**: wrong guess? Add more examples of the right thing and train again.

This is called a **nearest-neighbour** model. Real models like YOLO learn in a smarter way,
but the idea is the same: **examples in, guesses out**. Try to fool your model: what if you dim the light,
or show a red cup when you trained on a blue one? Why does that happen?

## Your three rules

In the **Lab** tab you write three small functions in JavaScript:

1. **Rule 1, `isGrain(pixel)`**: is this one pixel part of a grain?
   Example: `return pixel.bright > 60;` (anything brighter than the black paper).
2. **Rule 2, `keepBox(box)`**: Grain Lab groups the pixels you picked that touch each other into **boxes**.
   Is this box a real grain, or just dust? Example: `return box.size > 40;`
3. **Rule 3, `labelBox(box)`**: is this grain good or bad? Return `"good"`, `"bad"` or `"?"`.
   Example: `return box.avg.r < 100 ? "bad" : "good";` (dark grains are bad).

Press **Run my rules** and watch the boxes and counts change on the live camera,
about 5 times a second.

## Work like a scientist

1. **Guess first.** Before you test, write how many of 20 grains you think your rules will get right.
2. **Test 20 grains.** Count how many it got right.
3. **Change only one thing** each round, so you know what helped.
4. Write every round in the **Worksheet**, including the bad ones. Mistakes are evidence.

## Words to know

- **Pixel**: one tiny dot of a picture.
- **RGB**: the red, green and blue numbers of a pixel.
- **Threshold**: a cut-off number, like "brighter than 60".
- **Model**: a program that learned from many examples.
- **Confidence**: how sure the model is, like "cup 85%".
- **Training**: showing a model many examples so it can make guesses.
- **Example** (or training data): one thing you show the model, with its name.

## Questions to think about

- Your Rule 1 also picks up dust. Which rule would you change, and how?
- Why does black paper make the job easier?
- Show the trained model something it was never taught. What does it say, and why?
