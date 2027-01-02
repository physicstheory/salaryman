// What Seiko and the people of Tōkonto say to each other when he stops to talk (game/talk.js decides which line, and when).
//
//   npc     what they say, by situation. Each line is recorded in the street's six voices ("~m0".."~f2"), so keep the list tight.
//   seiko   what he says when you press the button.
//
// Plain JSON between the markers: Tools/voice/build_voices.py reads it. Add a line, run the voice build, and it is spoken.
window.TALK_LINES = /*TALK*/{
  "npc": {
    "hello_warm": ["Oh, hello! Good to see a friendly face.", "Ah, hello. You look well.", "Hello! Nobody ever stops to say hello any more."],
    "hello_plain": ["Hello. Can I help you?", "Oh. Hello.", "Hello there. Do I know you?"],
    "hello_wary": ["Um. Hello. I'm in a bit of a hurry.", "Yes? What is it?"],
    "hello_cold": ["I know your face. Leave me alone.", "I have nothing to say to you."],
    "hello_again": ["You again! How are you getting on?", "Back already? Hello, hello."],
    "hello_staff": ["Welcome! Take your time.", "Hello! Let me know if you need anything."],
    "how_rain": ["Soaked through, but the plants needed it.", "I only came out for milk, and now look at it."],
    "how_hot": ["Melting. I'm walking from one air conditioner to the next."],
    "how_cold": ["Frozen. I've got two heat packs in each pocket."],
    "how_morning": ["Still half asleep. Ask me after my coffee."],
    "how_evening": ["Tired, but the good kind. Dinner's waiting."],
    "how_night": ["Should have been in bed hours ago, honestly."],
    "how_work": ["My boss calls it a family. My family lets me sit down.", "Three meetings today about having fewer meetings.", "Busy. But they fixed the coffee machine, so, hopeful."],
    "how_student": ["Exams next week. I'm studying by walking very fast."],
    "how_old": ["My knees say rain, my heart says dancing.", "Seventy years on this street. It was quieter, and the noodles were better."],
    "how_eating": ["Ask me when I've finished this. It's too good to rush."],
    "how_any": ["Can't complain. Well, I could, but who has the time?", "Good, thank you. And thank you for asking.", "Same as yesterday. That's how I like it."],
    "eat_ramen": ["There's a ramen shop near here. Get there before the queue does."],
    "eat_sushi": ["The sushi place nearby. Sit at the counter and let them choose."],
    "eat_shop": ["Honestly? The convenience store. Their rice balls saved my twenties."],
    "eat_stall": ["Follow the smoke! There's a food stall close by. Tell them I sent you."],
    "eat_none": ["Round here? Bring a sandwich."],
    "news_good": ["People say there's a young man in a suit who helps strangers. Was that you?", "They talk about you, you know. Nicely, for once."],
    "news_plain": ["They say the city never sleeps. It does. It snores.", "Somebody saw a cat riding the train by itself. Nobody was surprised."],
    "news_bad": ["They say there's a man in a suit causing trouble. He looks a lot like you.", "Mothers are telling their children about you. Not as a bedtime story."],
    "bye_warm": ["Take care of yourself. Eat properly!", "It was nice talking to you. Really."],
    "bye_plain": ["Right. Goodbye, then.", "Have a good day."],
    "insult_back": ["Your tie is crooked and so are you.", "I've scraped better things off my shoe.", "Big words from a small salaryman."],
    "insult_hurt": ["What did I ever do to you?", "That was cruel. I hope you know that."],
    "insult_last": ["One more word. I dare you.", "That's enough. I'm calling the police."],
    "shove": ["I warned you!", "Get out of my face!"],
    "sorry_yes": ["All right. We all have bad days.", "Apology accepted. Get some sleep, eh?"],
    "sorry_no": ["Keep your apology. I don't want it.", "Sorry? You should be."],
    "gift_yes": ["For me? Are you sure? Thank you!", "Oh, I haven't eaten all day. Bless you."],
    "gift_no": ["I don't take food from strangers."],
    "gift_drink": ["Just what I needed. Thank you so much."],
    "vendor_hello": ["Hot and fresh! What can I get you?", "Come in, come in! It's all good, but the yakitori is best."],
    "vendor_thanks": ["There you go! Careful, it's hot!", "Enjoy! Come back hungry!"]
  },
  "seiko": {
    "hello_morning": ["Good morning.", "Morning. Lovely day to be late for work."],
    "hello_day": ["Hello there.", "Excuse me, hello."],
    "hello_evening": ["Good evening.", "Evening. Long day?"],
    "ask_how": ["How are you doing today?", "How's life treating you?"],
    "ask_food": ["Is there anywhere good to eat round here?", "I'm starving. Where should I go?"],
    "ask_news": ["Heard anything interesting lately?", "What are people talking about?"],
    "bye": ["Well, I should get going. Take care.", "Nice talking to you. Goodbye."],
    "insult": ["Did you get dressed in the dark?", "You're in my way. You look like you always are.", "I've met vending machines with more personality.", "Move. Some of us have somewhere to be."],
    "insult_more": ["Was that too many words for you?", "Go on. Cry about it."],
    "sorry": ["I'm sorry. That was out of line.", "Forgive me. I don't know what came over me."],
    "gift": ["Here, have this. You look like you need it.", "Are you hungry? Please, take it."],
    "eat_good": ["Oh, that's good.", "I needed that."],
    "hungry": ["I really should eat something."]
  }
}/*END*/;
