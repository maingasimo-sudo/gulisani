import React from 'react';
import { Link } from 'react-router-dom';
import ContactDetails from '../components/ContactDetails';

const Page = ({ title, children }) => <div className="wrap narrow"><article className="panel prose"><h1>{title}</h1>{children}</article></div>;
const Reach = () => <><h2>Contact us</h2><ContactDetails /></>;

export const Contact = () => (
  <Page title="Contact us">
    <ContactDetails />
    <h2>Problem with an ad?</h2><p>Open the ad and choose “Report this ad”. Our team will look at it.</p>
    <h2>Question about an item?</h2><p>Message the seller from their ad. We do not own or hold the items on Gulisani.</p>
    <h2>Worried about a deal?</h2><p>Read <Link to="/safety">how to stay safe</Link> before you pay anyone.</p>
  </Page>
);

export const Safety = () => (
  <Page title="Stay safe on Gulisani">
    <h2>When you are buying</h2>
    <ul><li>Meet in a busy public place, in daylight, and take someone with you.</li><li>See and test the item before you pay.</li><li>Do not send a deposit, delivery fee or “release fee” in advance.</li><li>If the price looks too good to be true, it probably is.</li></ul>
    <h2>When you are selling</h2>
    <ul><li>Check that the money is in your own account before you hand anything over. A text message or screenshot is not proof.</li><li>Nobody needs your mobile money PIN to pay you. Never share it.</li></ul>
    <h2>Houses, plots and land</h2>
    <ul><li>Our team looks at a document for every property ad before it goes live. That is a basic check, not a guarantee of who owns it.</li><li>Always visit. Do not pay for a viewing.</li><li>Before you buy, search the title at the Lands and Deeds Registry, or ask a lawyer to do it.</li></ul>
    <h2>Something wrong?</h2><p>Use “Report this ad” on the ad. If you have lost money or feel in danger, contact the police.</p>
  </Page>
);

export const Terms = () => (
  <Page title="Terms of use">
    <h2>What Gulisani does</h2><p>Gulisani is a place to advertise. The sale is between the buyer and the seller. We do not own, hold, inspect or deliver items, and we are not a party to any sale or lease.</p>
    <h2>Your account</h2><p>You must be 18 or older. Give true details, keep your password private, and use one account.</p>
    <h2>Your ads</h2><p>Only advertise what you have the right to sell or let, and describe it honestly. You may not advertise stolen or fake goods, weapons, illegal drugs, prescription medicine, protected wildlife or anything else that is against the law. We can edit, refuse or remove any ad, and suspend accounts that break these terms.</p>
    <h2>Property ads</h2><p>You must show a document that supports your right to advertise the property. Our team reviews it before the ad goes live. Approval is not a guarantee of ownership and does not replace your own checks.</p>
    <h2>Paid features</h2><p>Bumped ads, seller contacts and early access last for the time shown when you pay. They do not renew by themselves. Paid adverts are always labelled.</p>
    <h2>Ratings</h2><p>After a sale, the buyer and the seller can each rate the other from 1 to 5. Be honest, and never offer or take anything for a rating. If a rating is fake or unfair, choose “Report an unfair rating” in the chat. Our team can remove it.</p>
    <h2>Responsibility</h2><p>We work to keep Gulisani safe but cannot promise that every ad or user is genuine. Nothing here removes rights you have under Zambian law.</p>
    <h2>The law that applies</h2><p>These terms, and your use of Gulisani, are governed by the laws of the Republic of Zambia. If we cannot settle a dispute by talking, the courts of Zambia will decide it.</p>
    <Reach />
  </Page>
);

export const Privacy = () => (
  <Page title="Privacy notice">
    <h2>What we keep</h2><p>Your name, email, password (scrambled so nobody can read it), phone number if you add one, your ads and photos, your messages, your reports, your sales and the ratings you give and receive, and a record of payments. For 30 days we also keep a list of the emails we sent or were asked to send: the address, the subject and whether it went, but not what it said. We never receive your card number or mobile money PIN.</p>
    <h2>Property documents</h2><p>If you advertise a property, we keep the document you send so our team can check it. Only our team can open it. It is deleted when you delete the ad or close your account.</p>
    <h2>Who sees what</h2><p>Anyone can see your ads, the name you choose and your average rating. People you message see your messages. Buyers who pay for contact access can see your email and phone number.</p>
    <h2>Your location</h2><p>If you sort by nearest, your browser asks first. We use a rough position to sort that search and do not save it.</p>
    <h2>Companies that help us</h2><p>Our web host stores the site and its data. Payments are handled by a payment company. We do not sell your details.</p>
    <h2>Your rights</h2><p>The Data Protection Act, 2021 of Zambia gives you rights over your details. You can ask us for a copy of what we hold about you, or to correct or delete it. Write to us at the address below.</p>
    <h2>Your choices</h2><p>You can change your details or close your account at any time from the Account page. Closing it deletes your ads, photos and documents and removes your name, email and phone number. Messages you sent stay with the person who received them.</p>
    <Reach />
  </Page>
);
