import { MongoClient } from "mongodb";
import dedicationData from "./dedication-data.js";

const client = new MongoClient(process.env.MONGODB_URI, { maxPoolSize: 10 });
const notes = client.db("ramen").collection("dedications");
await notes.createIndex({ nameKey: 1, sentAt: -1, _id: -1 });
await notes.createIndex({ sentAt: 1, _id: 1 });

const fields = { _id: 0, id: "$_id", name: 1, title: 1, artist: 1, trackId: 1, sentAt: 1, note: 1 };
export default {
  firstRecipient() {
    return notes.findOne({}, { sort: { sentAt: 1, _id: 1 }, projection: { _id: 0, name: 1 } });
  },
  byId(id) {
    return notes.findOne({ _id: id }, { projection: fields });
  },
  byName(nameKey) {
    return notes.find({ nameKey }, {
      sort: { sentAt: -1, _id: -1 },
      projection: { ...fields, note: { $substrCP: ["$note", 0, 181] } },
    }).toArray();
  },
  async insert({ id, ...letter }) {
    try {
      await notes.insertOne({ _id: id, ...letter, nameKey: dedicationData.nameKey(letter.name) });
      return true;
    } catch (error) {
      if (error.code === 11000) return false;
      throw error;
    }
  },
};
