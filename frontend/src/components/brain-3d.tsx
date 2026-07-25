"use client";

import React, { useRef, useEffect, useState, useCallback } from "react";
import * as THREE from "three";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { motion, AnimatePresence } from "framer-motion";

// ── fsaverage5 vertex layout ──────────────────────────────────────────────────
const RH = 10242; // right-hemisphere offset
const N_LH = 10242;

// ── Real HCP-MMP 1.0 vertex assignments via Destrieux atlas on fsaverage5 ──────
// Compact base64 Uint8Array: index=LH vertex (0-10241), value=dim (0=unassigned,
// 1=visual, 2=auditory, 3=language, 4=executive)
const VTX_DIM_B64 =
  "AAAEBAADAQEAAAMAAAQEAAMAAAQABAQAAAADAgADAwMBAQEAAAAAAAEBAAQAAAAAAAAABAQEBAQABAQAAAMAAwMDAwADAAEAAAAEAAQAAAAAAgADAwMBAQEAAAEAAAAEBAADAAAAAAAABAAEBAQEBAQABAQAAAAAAwMAAgIAAAMCAgEBAwMAAQEBAQEBAAAAAAAAAAAAAQMAAAADAQEAAAAAAAAAAAAAAAAAAAQEBAQEBAQAAAMAAAMAAwADAAAAAAAEBAQAAAAAAAADAwMBAQEBAQEAAAAEBAQEBAAAAAAAAAAAAAAAAAAABAQEAAQEAAQEBAQEBAQEBAQEBAQEAAAAAAAAAAQDBAQDAAACAgIAAAAAAAMDAwICAgIDAwMDAwMDAgAAAAMDAwEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgMCAAAAAAADAAMAAwMDAwEBAQEAAQEBAAAAAQAAAQAAAAAABAAAAAAAAAAAAAAAAAQAAAQEBAQEBAAAAAQEBAQCAgAAAwMDAAMDAwMAAwAAAAMAAQAAAAAAAAAEAAQEAAAAAAAAAAAAAAIDAwMDAwEBAQEBAAAAAQEAAAAABAAEBAQEBAADAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAAAAAQEBAQEBAQEBAAAAAAABAQEBAQAAAAAAAAAAAAAAAMABAMAAAAAAgICAgAAAAAAAAMCAgMCAgICAgEBAQEDAwMDAwMAAAADAAEBAQEBAQEBAQEBAQEBBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEAAQMDAwIDAAMAAAEBAQMDAQEAAQEBAQEBAAABAAAAAAAAAAABAAAAAAAAAAAAAAQEBAQEBAQAAAAAAAMDAwMDAAAAAAAEBAQAAAAAAAADAwMBAQEBAQEAAAAEBAQEBAAAAAAAAAAAAAAAAAAABAQEAAAABAQEBAQEBAQEBAQEBAQEAAAABAQEBAQEBAAAAAACAgIAAAAAAAMDAwICAgIDAwMDAwICAgAAAAMDAwMBAQEBAQEBAQAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAAAICAAAAAAADAwMAAAMDAwEBAQEBAQEBAAAAAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAQEBAQEBAQEBAAEBAAEBAQEBAQEBAQAAAADAAMDAwADAAAAAAMDAwMAAAAAAwAAAAMDAwMAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAgADAwMDAwMDAwEBAQEBAQEBAAAAAQEBAQEAAAAAAAAEBAAAAAQEBAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQABAQEBAQEBAAAAAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQABAQEBAAEBAQEBAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAABAAEBAAAAAMDAwMDBAQEAwMDAwMDAwAAAAACAgICAgIAAAAAAAAAAAAAAAAAAAAAAAMDAwMDAgICAwMDAgICAgICAgICAgIBAQEDAwMBAwMDAwMDAwMDAwMDAwMDAgAAAAAAAAAAAwADAwMBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQQEAAAAAAAAAAAAAAAAAAAAAAEAAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAABAQEBAgMDAwMDAwMCAgIAAAADAwMDAAMDAAEBAQEAAAEBAQAAAwMDAwEBAQEDAAAAAAEBAQEBAQEBAQEBAAAAAAAAAAEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAQEBAQAAAADAwAAAAADAwMAAwAAAwMAAAAAAAAAAAAEBAQEBAAAAAAAAAAAAAADAwMDAwEBAQEBAQEBAQEAAAAAAAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQAAAQEBAQEAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAEBAQABAQDBAQEAwMDAwACAgICAAAAAAAAAAAAAAMDAwMDAwMCAgICAgIDAQMDAwMDAwMDAwMDAgAAAAAAAwMDAwEBAQMBAQEBAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgICAgICAgAAAAAAAAABAQMDAwAAAAMDAwMDAwEBAQEBAQAAAAAAAQEBAAAAAAABAAEBAQEAAAAAAAAAAAAABAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAQEBAQAAAQAAAQEBAQEBAQEBAQEBAAAAAAEAAAABAQEBAQEBAQEBAQCAgIAAAAAAAAAAwMDAwMDAAADAwIDAwMDAwMDAwMDAwAAAAADAAMDAwMBAQEBAQAAAQEBAQAAAAAAAAAAAAAAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAICAgIDAwMDAwMDAwMDAwEBAQEBAQEBAQEBAAAAAAABAQEBAQEAAAAAAAAAAAQEBAAAAAAABAQEBAQEBAQEBAQEBAMDAwMDAAADAwMDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADBAQEBAQEBAQEAAAEBAQEBAQEBAAAAAAAAAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAAAAAAABAAAAAAABAQEBAQEBAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwMDAwMDAwMABAQDBAMDAwAAAAAAAAAAAAAAAgMCAgICAgICAAACAAAAAAAAAAAAAAAAAAAAAAMDAwMDAwMCAgMDAwICAgICAgICAgICAgICAwEBAQEBAQEBAQMDAwMDAwMDAwMDAwMDAwMDAwMAAAAAAAAAAAEAAAADAwABAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBBAQEAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAAAAAAAAAAIBAAAAAAAAAAAAAQEBAQEBAQEAAAMDAwMDAwMDAwICAgICAwMAAAMDAwMDAAAAAAEBAQEBAQEBAQMDAwMDAQEBAQEBAQMAAQAAAQEBAQEBAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEAAAAAAAAAAAAAAAQEBAQEBAQAAAAAAAMDAwMDAAAAAAAEBAQAAAAAAAADAwMBAQEBAQEAAAAEBAQEBAAAAAAAAAAAAAAAAAAABAQEAAAAAAQEBAQEBAQEBAQEBAQEAAAABAQEBAQEBAAAAAACAgIAAAAAAAMDAwICAgIDAwMDAgICAgAAAAMDAwMBAQEBAQEBAQAAAAEAAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAwMAAAADAAEBAQEBAQEBAAAAAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQAAAADAwMDAwAAAAAAAAADAwMAAAADAwAAAAMDAwMAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAADAwMDAwMDAwEBAQEBAQEBAAAAAQEBAQEAAAAAAAAAAAAAAAQEBAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQAAAAABAQEAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEAAAAAAAEAAQEBAQEBAQEBAQEBAAAAAAAAAACAgICAgAAAAAAAAAAAAMDAwMDAgICAgICAgIDAwMDAwMDAwMDAwICAgAAAAAAAwMDAwMDAwMBAQEBAQEBAQEBAQEBAQAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgICAgIAAAAAAAAAAAADAwMDAwAAAAMDAwMDAwEBAQEBAQEBAQEBAQEBAAAAAAABAQEBAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEAAAAAAAAAAAAAAQEBAQEBAQEBAQEBAQEBAAEAAQEBAQEAAAEBAQEBAQEBAQEBAQEBAQAAAAAAAMDAwAAAAMDAwADAAAAAAAAAAMDAwMDAwMDAwAAAAAAAAADAwAAAAAAAwMDAwMDAwMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAICAgIDAwMDAwMDAwMDAwMDAwEBAQEBAQEBAQEBAQEBAAAAAAABAQEBAQEBAQEAAAAAAAAAAAAAAAAEBAAAAAAABAQEBAQEBAQEBAQEBAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQEBAQAAAAEBAQEBAQEBAQEBAAAAAAAAAAAAAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAAABAAABAQEBAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAAAAAAAAwMDAwMDAwMDBAQEBAQDAwMDAwMDAwMAAwMAAAAAAAAAAAACAgICAgICAgICAgIAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMDAwMDAwMDAgICAgICAwMDAwMCAgICAgICAgICAgICAgICAgICAgIBAQEBAQMDAwMBAQEBAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAgAAAAAAAAAAAAAAAAAAAAAAAwMDAwMDAwEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQABAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAEBAQEBAQEBAgMDAwMDAwMDAwMDAwMAAgICAgAAAAAAAwADAwMDAwMAAAADAwADAQEBAQEBAQAAAAABAQEBAQMAAAADAwMDAwMBAQEBAQEBAQMDAwAAAAAAAAEBAQEBAQEBAQEBAQEBAQEBAQEAAAAAAAEAAAAAAAAAAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQAAAAAAAADAwMDAwAAAAAAAAAAAAADAwMDAAAAAAAAAwAAAAADAwMDAwMAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAADAwMDAwMDAwMDAwEBAQEBAQEBAQEBAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQAAAAABAQEBAQEBAQEBAAEAAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAAAAQDBAQDAwMDBAQEBAQAAwMDAwMDAwMAAAAAAAACAgICAgICAgICAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMDAwMDAwMDAwMDAwMDAgICAgICAgICAgICAgICAgIBAQEDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMCAgAAAAAAAAAAAAAAAwMDAwMDAwMDAQEBAQEBAwEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgICAgICAgICAwMCAgIAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQMDAwMDAwMAAAAAAAADAwMDAwMDAwMDAwMDAwEBAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAABAQEBAQEBAAAAAAAAAAAAAAAAAAEBAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAAEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAQAAAAAAAAABAQEBAQAAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEAAAAAAAAAAAAAAAEBAAEAAAAAAAAAAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQCAgICAgAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwMDAwMDAwMDAwMDAAAAAAAAAAMDAwMCAwICAgIDAwMDAwMDAwMDAwMDAwADAwMDAwMDAwADAwMDAwAAAAAAAAAAAAMDAAAAAwMDAwMDAwMDAwMDAwMBAQEBAQABAQEBAQAAAAAAAAEBAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAQEBAQEBAQAAAAAAAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAgIAAAAAAAAAAgICAgICAgICAgADAwMDAwMDAwMDAwMDAwMDAwMDAwMDAAMDAAAAAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAAAAAAAAAAAAAAABAQEBAQEAAAABAQEBAQEBAQEAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQEBAQEBAAAAAAAAAAAAAQAAAQAAAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAMDAwMDAwMDAwMDAAAAAAAAAwMDAwMDAwMDAwMDAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMDAAADAAADAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMDBAQEBAQEBAQEBAQEBAQEBAQEBAAAAAAEAAAAAAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAAAAAAAAAAAAAAABAQABAAAAAAAAAAAAAAAAAAABAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQABAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAMDAAMDAwMDAAAAAwMDAwMDAwMDAwMDAwMDBAQEBAQEAwMDBAQEAwMEAwMDAwMDAwMAAAAAAAAAAAAAAAAAAwAAAAAAAAAAAAAAAAAAAAAAAwMDAwICAgICAgICAgICAgICAgICAgICAgIAAAACAgICAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAMDAwMDAwMDAwMDAwMDAwMDAwMDAwIDAwMDAgMDAwMDAwMDAwMDAwICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgICAgIDAwEBAQEBAQEBAQEBAQEBAwEBAQEBAQEBAQEDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAQEAAAAAAAAAAAADAwMDAwMDAAAAAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBBAQEBAQEBAQEAAAAAAAABAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAEBAQABAQEBAAAAAAAAAAAAAAAAAAAAAAAAAAACAAICAgIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAABAQEBAQEBAAABAQEBAQEBAQEBAQEBAQAAAAMDAwMDAwMDAwIDAwMDAwMDAwMDAwMDAwMDAAACAgICAgICAwICAgACAgICAwMDAwMDAwAAAAADAwMDAwMDAwADAwMDAwMDAAAAAAAAAAAAAAEBAQEBAQEBAQEBAQABAQEBAQEBAQEBAQEBAQMDAwADAwMDAwMDAwMDAwMDAAEBAQEBAQEBAQEBAQEBAQEBAQMBAQAAAQABAQEBAQAAAQEAAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQEBAQEBAQEBAQEBAQEBAQAA";

// vertex→ROI index (0-16 = ROI index, 255 = unassigned)
const VTX_ROI_B64 =
  "//8PEP8LAwD//wz//xAN/wv//w3/DQ////8IB/8LDAoBBAD//////wIB/w3/////////EA0NDRD/DRD//wj/CwsMC/8L/wT///8P/w//////Bv8MCgwAAAH//wD///8NEP8L////////Df8ODhANDw//Dw//////CAn/BQf//wsHBwMDDAz/AwMEAAAE////////////Agz///8KAgH//////////////////w0NDRAQEA3//wj//wv/C/8L//////8PDw////////8MDAwAAAMAAAD///8NDQ0NEP//////////////////DQ0O/w4O/xAQDQ0NDQ8PDw0NDQ8N/////////xAIEA0J//8FBQX//////wsLCwcHBwcMDAwLDAwMB////wsLCwMEBAQEBAEDAf//////////////////////////////BwwH//////8K/wr/CgoKCgABAQH/AgIC////Af//Av//////EP///////////////xD//w0NDQ0NDf///w0NDQ0HB///CAsL/wsMDAz/C////wv/BP////////8P/w8P/////////////wYKCgoKCgABAAEC////AAH/////EP8QDQ0QEP8L////////////////////////DQ8NDg4ODv///xAQDRANDQ0ND///////Dw8PDw///////////////wj/EAn/////BwcHBf///////wsHBwsHBwcHBwMDAwMKDAwMDAz///8L/wEDAwMEAAQAAAAAAAAAD///////////////////////////////AgL/AgwMCgcK/wr//wEEBAoKBAT/AgABAQEB//8C//////////8C/////////////xANDRAQEBD//////wsLCwsL//////8PDw////////8MDAwDAQMAAAD///8NDQ0NEP//////////////////DQ0O////DhAQDQ0NDQ8PDw0NDQ0N////DQ0PDxAQEP////8HBQf//////wsLCwcHBwcMDAwLDAcHB////wwLCwsEBAQBAQEBAf//////BAT//////////////////////wcH//////8KCgr//woKCgAAAAICAgIC////AQH//////////////////////////////////////////xD//////w0NDQ0NDQ0NDf8QDf8NDQ0NDQ0NDQ3///8I/wgICP8L/////wsLDAv/////C////wsLCwv///////////////////8PDw8PDw8PD///////////////////Bv8MCgwMCgoKCgAAAAEAAQEB////AAAAAQH///////8QEP///w0NDRANDQ0QEBAQEP//////////////////////////////////////////////////////////DQ0NDg4ODg7/Dg4ODg4ODv///////xAQEBAQDQ0QEBANDQ0NDQ0NDQ0NDQ//Dw8PD/8PDQ8PDw8PDw8PDw8PDw8P////////////////////////D/8PD////wgICAgIEBAQCQkJCQkJCf////8HBwUFBQX//////////////////////wsLCwsLBwcHCwsLBwcHBwcHBwUHBwcDAwMMDAwDDAwMDAwMDAwMDAwMDAwMB///////////C/8LCwsDAQEBAwMDAwMEBAQAAAAAAAQAAAQEBAAEAAQDAAMDAw8P/////////////////////wT/BAT///////////////////////////////////////////////////8C//8CAgICBwwMDAwMCgoGBwf///8KCgoK/woK/wIDAwP//wQEBP//CgoKCgQEBAQK/////wAAAAEBAQEBAAEB////Af///wICAgIC/////////////////////////wL//////////////////////////////w0NDQ0NEBAQDRANEBD///8ICP////8LCwv/C///Cwv///////////8PDw8PD/////////////8MDAwMDAAAAAEBAAAAAAD//////w0NDQ0NDQ0QEP//////////////////////////////////DQ0NDQ7//w4ODg4O/xAQEBAQEA0NDQ0NDQ8PDw8PDQ0NDQ8PDQ0N//////////////8PDxD/EBAIEBAQCQkJCf8FBQUF/////////////wsLCwsLCwsHBwcHBwUMAwwMDAwMDAwMDAwMB///////CwsLCwMDAwwEBAQEBAQEBAQEBAQBA////////////////wT/////////////////////////////////////BwcHBwcGB/////////8DAwoKCv///woKCgoKCgAAAAEBAf//////AgIC//////8C/wICAgL/////////////DQ0NDf///////////////////////////w7//////////xAQEBD//xD//w0NDQ0NDQ0NDQ0NDf////8Q////DRAQDQ0QDRAQDQ0HBwf/////////CAsLCwsL//8LCwcMDAwMDAsLDAwLC/////8L/wsLCwwEBAQEBP//BAQBAf///////////////////w8PDw///////////////////////////wYGBgYKCgoKCgoKCgoKCgAAAAAAAAABAQIC//////8AAAAAAQH//////////xAQEP//////EBAQEA0NDQ0NEBAQEAsLCwsL//8LCwsL//////////////////////////////////////////////////////////8LDw8NDQ8NDQ4O//8ODg4ODg4ODv///////////xAQEBAQDQ0NDRAQEA0NDQ0NDQ0NDQ0NDQ0ND///////D///////Dw8PDw8PDw8PDw8PDw8PDw//////////////////////////////////////CAgICAgICAj/EBAJEAkJCf//////////////BwwHBwcFBQcF//8H/////////////////////wsLCwsLCwsHBwsLCwcHBwcHBwcHBwcHBwcHDAMDAwMDAwMDAwoKDAwMDAwMCgoKCgwMDAwMDAz//////////wH///8LC/8BAQEBAQMDAwMDAwMEAAQAAAQAAAAAAAQAAAQAAAAAAAAAAAAAAAADDw8P//8P/////////////////////////wQE/////////////////////////////////wAA/////////wYC////////////AgICAgICAgL//wwMDAwMDAoKCgcHBwcHCgr//woKCgoK/////wMBAQEBAQMCAgoKCgoKBAQEAgIEAgr/Av//AgAAAAABAQEBAQEBAQEBAQH//////////////////////////////////////////wICAgL//////////////xANEBAQEBD//////wsLCwsL//////8PDw////////8MDAwDAwMAAAD///8NDQ0NEP//////////////////DQ0N/////xAQDQ0NDQ8PDw0NDQ0N////DQ0PDxAQEP////8HBwf//////wsLCwcHBwcMDAwLBwcHB////wwLDAsEBAQBAQEBAf///wT/BAT///////////////////////////////8KCgr///8K/wAAAAICAgIC////AQH//////////////////////////////////////////////////w0NDQ0NDQ0NEBAQDQ0NDQ0NDQ0NDQ3///8ICAgICP////////8LCwv///8LC////wsLCwv///////////////////8PDw8PDw8PD/////////////////////8MDAwMCgoKCgAAAAEBAQEB////AAAAAAD//////////////w0NDQ0NDQ0QEBAQEP//////////////////////////////////////////////////////////DQ0NDg4ODg7/Dg4ODg4ODg4O/////xAQEBAQDQ0QEBANDQ0NDQ0NDQ0NDQ8PDw8PDw8PDQ0NDw8PDw8PDw8PDw8N////////////////////////Dw8PD////wgICAgIEBAQCQkJCQkJCf////8HBwUFBf///////////////////////wsLCwsLBwcHCwsLBwcHBwcHBwUHBwcDAwMMDAwMDAwMDAwMDAwMDAwHDAcMB///////////CwsLAwMDAwMDAwMDAwMEBAQAAAAAAAQEBAQEBAQEBAQDAwMDAw8P/////////////////////wQEBAT//////////////////////////////////////////////////////wICAgICBwcHDAwMCgoGBwf//////wr/////AgIDAwP///8E/////woKCgQEBAoK/////wAAAAEBAQEBAAEB/////////wICAgIC/////////////////////////////////////////////////////////////////////////////w0NDQ0NDQ0NEBAQDRANDRAQEBAQEBD///8ICAgICP////////8LCwsLCwv/C///CwsLCwv///////////////////8PDw8PDw8PD/////////////////////8MDAwMDAwMDAAAAAMBAQEBAAAAAAAAAAD//////////w0NDQ0NDQ0NDQ0QDRAQEP//////////////////////////////////////////////////////////DQ0NDQ0NDg7///8ODg4ODg4O/////xAQEBAQEBANDQ0NDQ0NDQ0NDQ0NDQ8PDw8PDw8PDQ0NDQ0NDw0NDQ0NDQ0N//////////////8N////////Dw8PDxAQEBAQEAgIEBAQ//8JCQkJ//////8FBQUFBQUFBf///////////////////wsLCwsLCwsLCwsHBwcHBwcHBwcHBQUMDAwMDAwMDAwMDAwMDAwMDAwHBwcHB///////////CwsLCwsLCwsDCwwMDAwEBAQEBAQEBAQEBAEEBAQEBAQBAQEBAf///////////////////////wQEBAT/////////////////////////////////////////////////////////////BwcHBwcHBwcG//////////////////8DAwMKCgoKCv///woKCgoKCgoKCgoKCgAAAAAAAQEBAf//Av//////AgICAgIC//////////8AAgIBAgICAgL/////////////////////////////Df///w0NEP///////////////////////////////////////////////////////////////////////////////////////xAQ/xAQEP///////////////////w0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0N//////8QEBD/////////DQ0NDQ0NDQ0NDRAQDQ0NDQ0QEBAQDQ0NDQ0HBwf///////////////////8ICAgICAsLC/8L/wv/////C/8LCwsLCwcHBwcMDAwMDAwMDP8L//8LCwwMDP8L/wsLC////////wsLC/8LCwsLCwsLCwwLDAz/BP////8EBP///////wQEBP//AQEBAf////////////////////////////8P/w8PDw//Dw8PDw8PDw8PDw8PD////////////////////////////////////////////////////////wYGBgYGBgYKCgoKCgoKCgwMDAoKCgoKCgoKCgoKCgAAAAAAAAAAAAAAAQABAQEBAQEBAgIC//////////8AAAAAAAAAAAAAAQEBAQH///////////////////////8QEBAQEP//////////DQ0NEA3//xAQEA0QEBAQEA0NDQ0NDQ0NDRANEBAQEBAQEBAQEAsLC/8LCwsL////////CwsLC/8L/wv///////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////8LDQ8NDQ0NDw0NDQ0ODg4ODg4ODg4O/w4ODg4ODg4ODg4ODg4ODg4ODg4ODv///////////////////////////////xAQEBAQEBAQEBAQEBAQDQ0NDQ0NDQ0QEBAQEBAQEA0QDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0ND///////////Dw8P////////////////DQ0NDw8PDw8NDQ8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8P//////////////////////////////////////////////////////////////////////////////////////////8I////CAgICP8ICAgICAgICAgICAj/DRAQEBAQEBAQEBAJCQkJCQkJ/wn/////////////Cf////////////////8HBwcHBwcHBwUFBQUFBQUFBQX//////wcHB////////////////////////////////////////////////////////wsLCwsLCwsLCwsLBwsLCwsLBwcHBwcHCwsLCwsLCwsHCwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcDAwMDAwMDAwwDDAMDAwMDAwMDAwoKCgwMDAwMDAwMDAwMDAwMDAwKCgwKCgoKCgoMDAwMDAwMDAwMDAwMDAwMDAwMDP///////////////////////////wEB////C////wsLCwsLC///////AQEBAQEBAQEBAQEDAwMDAwMDAwMDAwMDAwMEBAQEBAAAAAQEBAAAAAAAAAAAAAAAAAQEBAAAAAAABAQEAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAADAwMDAw8PDw8PDw8P/////////////////////////////////////////////////////////////////////////wQEBAT///////////////////////////////////////////////////////////////////////////////////////8ABP///////////////////////////wb/////////////////////////////AgL/AgICAgIC////AgICAgICAgICAgICDAwMDAwMDAwMDAwMDAwMDAoKCgoKCgr//wcHBwcHB/8H////CgoKCgr///////8KCgoKCgr///8KCgoK//////////8DAwMBAwEBAQMD/wQBAQEBAQMEBAQCBAoKCgoKCgoK/woKCgoKCgQEBAQEBAICAgQEBAQEBAoKCv///////////////wAAAAAAAAAAAAABAQEBAQEBAQEBAQEBAQEBAQEBAQH/////AQEBAQEB/wH///////////////8CAgL//////wICAgIC//////////////////////////////////////////////////////////////////////8CAgICAgICAgIC/////////////////////////////////w0NDQ0NEBAQEBAQEBD/////CP////8LCwsLCwsLCwv///////////8PDw8PD/////////////8MDAwMDAMAAQMDAAAAAAD//////w0NDQ0NDQ0QEP//////////////////////////////////DQ0NDQ7/////Dg4O/xAQEBANDQ0NDQ0NDQ8PDw8PDQ0NDQ0NDQ0N//////8N/w0NDw8PDxAQEBAQDf////////8HBQcHB////////////wsLCwsLBwcHBwcHBwcMDAwMDAsMDAwMDAcHB///////CwsLCwsLCwsEBAQEBAEBAQEBAQEBAf//////////////BAT/////////////////////////////////////BwcHBwf///////////8KCgoKCv///woKCgoKCgAAAAABAgICAgICAgIC//////8BAQEB////////////////////////EP///////////////////////////////////////////////////xAQ/////////////w0NDQ0NDQ0NDQ0NDQ0NDf8Q/xANDQ0N//8NDQ0NDQ0NDQ0NDQ0NDQ3//////wgICP///wgICP8L/////////wsLCwsMDAwLC/////////8LC///////CwsLCwsLCwv///////////////////////////////////8PDw8PDw8PDw8PDw8P/////////////////////////////////wYGBgYKCgoKCgwKCgoKCgoKCgAAAAAAAQABAQEBAQEB//////8AAAAAAAAAAQH///////////////8QEP//////DQ0NDQ0QDQ0NDQ0NDRAQEBAQEBAQEP//////////////////////////////////////////////////////////////////////////////////////////////////////////DQ0NDQ0ODg4ODg4ODg7///8ODg4ODg4ODg4ODv///////////////xAQEBAQEBAQEA0NDQ0QEBAQEA0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDf//D///Dw8PD////w8PDQ0NDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8P//////////////////////////////////////////////8PDw8PD///////CAgICAgICAgIEBAQEBAJCQkJCQkJCQn/CQn///////////8HBwcHBwUFBQUFBQX///8H/////////////////////////////////wsLCwsLCwsLBwcHBwcHCwsLCwsHBwcHBwcHBwcHBwcHBQcHBwcHBwcDAwMDAwwMDAwDAwMDCgwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMB///////////////////////CwsLCwsLCwEBAQEBAQMDAwMDAwMDAwMEBAQEBAQEAAAAAAAAAAQEAAAABAQEBAQABAQAAAQEAAMDAwMDAwMDAw8PDw8P////////////////////////////////////BP8EBAQEBAT///////////////////////////////////////////////////////////////////////////////////////////////8C/wICAgICAgICBwwMDAwMDAwMDAoKCgr/BwcHB///////Cv8KCgoKCgr///8KCv8KAgIDAwMBAf////8EBAQEBAr///8KCgoKCgoEBAQEBAQEBAoKCv///////wAAAAAAAQEBAQEBAQEBAQEBAQH//////wH/////////AgICAgICAgIC////////////////////////////////////////////Av///////////////////////////////////////////////////////////////////////////w0NDQ0NDQ0NDQ0NEBAQEBAQEA0NDQ0NDQ0NEBANDRD///////8ICAgICP////////////8LCwsL////////C/////8LCwsLCwv///////////////////////////8PDw8PDw8PDw8PD/////////////////////////////8MDAwMDAwMDAwMDAAAAAAAAAEBAQEBAAAAAAAAAAAAAAD//////////////w0NDQ0NDQ0NDQ0NDQ0NDQ0NEBAQEP//////////////////////////////////////////////////////////////////////////////////DQ0NDQ0NDQ0ODg7/////Dg4ODg4ODg4ODv8O/////xAQEBAQEBAQEBAQEBANDQ0NDQ0NDQ0NDQ0NDQ0NDQ8PDw8PDw8PDw8PDQ0NDQ0NDQ0PDw8PDw8NDQ0NDQ8P/////////////////////////////////w8PDw8PD////xAIEBAICAgIEBAQEBD/CQkJCQkJCQn///////8FBQUFBQUFBQUF/////////////////////////////wsLCwsLCwsLCwsLCwsLBwcHBwcHBwcHBwcHBwcFBQUDAwMMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwMDAwHB///////////////CwsLCwsLCwsLAwMDAwMDCwMDAwMEBAQEBAQEBAQEAAQEBAQEBAQEBAQEBAQEBAEBAwMDA/////////////////////////////////////8EBAT/////////////////////////////////////////////////////////////////////////////////////BwcHBwcHBwcHDAwGBwf///////////////////////8DAwMDAwoKCgoKCgr///////8KCgoKCgoKCgoKCgoKCgAAAAAAAAABAQEBAQH///////////////8CAgICAgIC/////////////////wICAgICAgICAgICAv//////////////////////////////////DQ0NDf8NDQ0NDf//////////////////////////////////////////////////////////////////////////DQ3/Dv///////////////////////////////w0NEBAQEBAQEBD/////////EBAQEA3//w0NDQ0PDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0N//////////////8QEP8Q/////////////w0NDRAQEA0NDQ0NEBAQDQ0NDQ0NEBAQEBANDQ0NDQ0HBwcHB///////////////////////////////CAsLCwsLCwsLCwsL/////////wsLCwsHCwcHBwcMDAwMDAwMDAwMDAsLC/8LCwwMDAwMC/8LCwsLC////////////wsL////CwsLCwsLCwsLCwsLDAwEBAQEBP8EBAQEBP///////wQEBAQEBAEBAQEBAf///////////////////////////////////////////w///////w8PDw8PDw///////w8P////////////////////////////////////////////////////////Bgb/////////BgYGBgYGBgYGBv8KCgoKCgoKCgoKCgwMCgoKCgoKCgoK/woK/////wAAAAAAAAAAAAAAAAAAAAAAAAABAQEBAQECAgIC//////////////8AAAAAAAD///8AAAAAAQEBAQH///////////////////////////8QEBAQEBAQEP///////////w3//w3//////xAQEBAQEBAQEBAQDQ0NDQ0NDQ0NDQ0NDQ0NDRAQEBAQEBAQEAsLCwsLCwsLCwsL////////CwsLCwsLCwsLCwsL/////////////////////////////////wsL//8L//8L/////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////wsLDw8PDw8NDQ8PDw8NDQ0ODQ0ND/////8O//////8ODg4ODg4ODg4ODg4ODg4ODg4ODg4ODg7///////////////8O/////////////////////xANEBAQEBAQEBAQEBAQEBAQDQ0NDQ0NDQ0NDRAQEBAQEBAQEBAQEA0NEBANDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDQ0NDw0NDw8PD///////////////Dw//D///////////////////Dw8PDw8PDw8PDQ8PDw8PDw8PDw8PDw8PDw//Dw8PDw8PDw8PDw8PDw8PDw8PDw8PDw8PDw///////////////////////////////////////////////////////////////////////////////////////////////////////w///////wgI/wgICAgI////CAgICAgICAgICAgICAgIEBAQEBAQCAgIEBAQCQkQCQkJCQkJCQn/////////////////Cf//////////////////////DAwMDAcHBwcHBwcFBQUFBQcHBwcHBwcFBQf///8HBwcH/////////////////////////////////////////////////////////////////wsLCwsLCwsLCwsLCwsLCwsLCwsLCwcLCwsLBwsLCwsLCwsLCwsLCwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcMDAMDAwMDAwMDAwMDAwMDDAMDAwMDAwMDAwMKCgoKDAwMDAwMDAwMDAwMDAwMDAwMDAoKCgoKCgoKCgoKCgoKDAwMDAwMDAwMDAwMDAwMDAwMDAz///////////////////////////////8BAQH///////////8LCwsLCwsL/////wEBAQEBAQEBAQEBAQEBAwMDAwMDAwMDAwMDAwMDAwMDAwMAAAAAAAQAAAAAAAQEBAQAAAAAAAAAAAAAAAAAAAQEBAQEBAQAAAQAAAQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAAAAAAAAAAAAAAAMDAwMDDw8PDw8PDw8P////////Dw8PD///////////////////////////////////////////////////////////////////////////BAQEBAQA/////////////////////////////////////////////////////////////////////////////////////////////////wAAAP8AAAAA//////////////////////////8G/wYGBgb/////////////////////////////////Av////8CAgICAgIC//8CAgICAgICAgICAgICAv///wwMDAwMDAwMDAcMDAwMDAwMDAoKCgoKCgoK//8HBwcHBwcHDAcHB/8HBwcHCgoKCgoKCv////8KCgoKCgoKCv8KCgoKCgoK/////////////wMDAwMDAwEBAQMDAf8BAQEBAQEBAQMDAgICAgoKCv8KCgoKCgoKCgoKCgoK/wQEBAQEBAQCAgICAgQEAgICAgoEBP//BP8CAgICAv//AgL//wAAAAAAAAAAAAAAAAEBAAABAQEBAQEBAQEBAQABAQEBAQEBAQEBAQEBAQEBAQEBAQEBAf///////////////////wL//////////wL/////////////////////////////////////////////////////////////////////////////////////////AgICAgICAgICAgICAgICAv//";

// ROI name list (index matches VTX_ROI byte values)
const ROI_NAMES_LIST = [
  "V1","V2_V3","V4_FFC","MT_MST","V_dorsal",
  "A1","A_belt","STS",
  "Broca44","Broca45","Wernicke","Angular","STS_lang",
  "DLPFC","FEF_SMA","ACC","sFront",
];

// Decode base64 → Uint8Array once at module level
function b64ToU8(s: string): Uint8Array {
  const bin = atob(s);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return arr;
}
const VTX_DIM = typeof window !== "undefined" ? b64ToU8(VTX_DIM_B64) : new Uint8Array(N_LH);
const VTX_ROI = typeof window !== "undefined" ? b64ToU8(VTX_ROI_B64) : new Uint8Array(N_LH).fill(255);

// Each region: cognitive dimension, display name, description.
// Colors: 1=visual (blue), 2=auditory (purple), 3=language (orange), 4=executive (red)
const REGIONS = [
  {
    id: "visual_primary",
    name: "Primary Visual Cortex (V1–V4)",
    dim: "visual_complexity",
    rois: ["V1","V2_V3","V4_FFC"],
    color: [0.0,  0.55, 1.0]  as [number,number,number],
    desc: "Calcarine sulcus and cuneus process raw visual signals — edges, contrast, spatial frequency, and colour from every frame of your video.",
    implication: "High activation = visually dense, attention-grabbing creative. Low = flat composition or slow pacing.",
  },
  {
    id: "motion",
    name: "Motion Cortex (MT+/V5)",
    dim: "visual_complexity",
    rois: ["MT_MST","V_dorsal"],
    color: [0.0, 0.78, 0.85] as [number,number,number],
    desc: "Middle temporal and dorsal occipital regions track optical flow, dynamic cuts, and moving elements in your creative.",
    implication: "Strong MT+ response = fast-paced, kinetic edit. Key predictor of initial viewer engagement.",
  },
  {
    id: "auditory",
    name: "Auditory Cortex (A1 + Belt)",
    dim: "auditory_demand",
    rois: ["A1","A_belt","STS"],
    color: [0.72, 0.0, 0.95] as [number,number,number],
    desc: "Heschl's gyrus (primary auditory cortex) and surrounding belt areas process music, voiceover, and sound design in your ad.",
    implication: "Sustained A1 engagement = strong sonic branding. Abrupt spikes may signal jarring audio cuts.",
  },
  {
    id: "language",
    name: "Language Network (Broca + Wernicke)",
    dim: "language_processing",
    rois: ["Broca44","Broca45","Wernicke","Angular","STS_lang"],
    color: [1.0, 0.45, 0.0]  as [number,number,number],
    desc: "Inferior frontal gyrus (Broca's), superior temporal (Wernicke's), and angular gyrus collaborate to decode spoken words, on-screen copy, and brand messaging.",
    implication: "Peak here = your tagline is landing in working memory. Low activity = messaging lost in noise.",
  },
  {
    id: "executive",
    name: "Prefrontal Executive Network",
    dim: "executive_load",
    rois: ["DLPFC","FEF_SMA","sFront"],
    color: [1.0, 0.08, 0.08] as [number,number,number],
    desc: "Dorsolateral prefrontal cortex (DLPFC) and superior frontal gyrus govern working memory, attention control, and cognitive effort during ad processing.",
    implication: "Elevated DLPFC load = mentally demanding creative. Risk of viewer fatigue or disengagement.",
  },
  {
    id: "attention",
    name: "Anterior Cingulate / ACC",
    dim: "executive_load",
    rois: ["ACC"],
    color: [1.0, 0.35, 0.65] as [number,number,number],
    desc: "Anterior cingulate cortex monitors conflict, salience, and motivational relevance — deciding whether your ad is worth sustained attention.",
    implication: "ACC activation = your creative triggers a decision-relevant signal. Critical for call-to-action moments.",
  },
] as const;

type RegionId = typeof REGIONS[number]["id"];

interface ActiveROI {
  region: typeof REGIONS[number];
  score: number;
  screenX: number;
  screenY: number;
}

// ── live activation colour map (deep purple → orange → red) ──────────────────
// floor=0.12 prevents near-black vertices that look like black mesh lines
function hotColor(t: number, out: THREE.Color): THREE.Color {
  const v = Math.max(0, Math.min(1, t));
  const floor = 0.12;
  if      (v < 0.25) { out.setRGB(floor + v*0.72, floor*0.3,  floor + v*3.0); }
  else if (v < 0.50) { out.setRGB(0.30 + (v-.25)*1.8, 0.0,   0.87 - (v-.25)*0.2); }
  else if (v < 0.75) { out.setRGB(0.75 + (v-.5)*1.0, (v-.5)*1.68, 0.82 - (v-.5)*3.28); }
  else               { out.setRGB(1.0, 0.42 - (v-.75)*1.68, 0.0); }
  return out;
}

// ── TRIBE-style hot ramp: deep red → orange → yellow → white ─────────────────
// Base floor of 0.13 prevents pure-black vertices that create sharp mesh edges
function tribeColor(t: number, out: THREE.Color): THREE.Color {
  const v = Math.max(0, Math.min(1, t));
  const floor = 0.13;
  if      (v < 0.25) { out.setRGB(floor + v * 4 * (0.55 - floor), 0, 0); }
  else if (v < 0.50) { out.setRGB(0.55 + (v-.25)*4*0.45, (v-.25)*4*0.18, 0); }
  else if (v < 0.75) { out.setRGB(1.0, 0.18 + (v-.5)*4*0.52, 0); }
  else               { out.setRGB(1.0, 0.70 + (v-.75)*4*0.30, (v-.75)*4*1.0); }
  return out;
}

// ── Spread bright colors into dark neighbors to eliminate black-patch artifacts ─
// Iterates over dark vertices and replaces them with the average of nearby
// bright index-neighbors (brain mesh vertices are ordered by surface region,
// so index proximity ≈ spatial proximity).
function spreadColors(colors: Float32Array, n: number, iterations = 5): void {
  const range = 14;
  const brightThreshold = 0.18;
  const temp = new Float32Array(colors.length);
  for (let iter = 0; iter < iterations; iter++) {
    temp.set(colors);
    for (let i = 0; i < n; i++) {
      const bri = (colors[i*3] + colors[i*3+1] + colors[i*3+2]) / 3;
      if (bri > brightThreshold) continue;
      let r = 0, g = 0, b = 0, cnt = 0;
      const lo = Math.max(0, i - range), hi = Math.min(n - 1, i + range);
      for (let j = lo; j <= hi; j++) {
        if (j === i) continue;
        if ((temp[j*3] + temp[j*3+1] + temp[j*3+2]) / 3 > brightThreshold * 0.5) {
          r += temp[j*3]; g += temp[j*3+1]; b += temp[j*3+2]; cnt++;
        }
      }
      if (cnt > 0) { colors[i*3] = r/cnt; colors[i*3+1] = g/cnt; colors[i*3+2] = b/cnt; }
    }
  }
}

// ── ROI-based colour from report cognitive profile (real atlas vertices) ───────
function roiColors(cogProfile: Record<string,number>, n: number): Float32Array {
  const arr = new Float32Array(n * 3);
  const grey = 0.38;
  for (let i = 0; i < n * 3; i++) arr[i] = grey;

  // Build dim→color+score map
  const dimColors: Record<number, [number,number,number,number]> = {};
  // dim byte: 1=visual, 2=auditory, 3=language, 4=executive
  const dimMap: Record<number, string> = {
    1: "visual_complexity",
    2: "auditory_demand",
    3: "language_processing",
    4: "executive_load",
  };
  // Find the best color for each dim (use first matching region's color)
  for (const reg of REGIONS) {
    const d = [1,2,3,4].find(d => dimMap[d] === reg.dim);
    if (d !== undefined && !dimColors[d]) {
      dimColors[d] = [...reg.color, cogProfile[reg.dim] ?? 0] as [number,number,number,number];
    }
  }

  // Color each LH vertex by its cognitive dimension
  const lhLen = Math.min(N_LH, n);
  for (let vi = 0; vi < lhLen; vi++) {
    const dim = VTX_DIM[vi];
    if (!dim) continue;
    const dc = dimColors[dim];
    if (!dc) continue;
    const [r, g, b, score] = dc;
    const fr = grey + (r - grey) * score;
    const fg = grey + (g - grey) * score;
    const fb = grey + (b - grey) * score;
    arr[vi*3] = fr; arr[vi*3+1] = fg; arr[vi*3+2] = fb;
    // Mirror to RH
    const ri = vi + RH;
    if (ri < n) { arr[ri*3] = fr; arr[ri*3+1] = fg; arr[ri*3+2] = fb; }
  }
  return arr;
}

// ── determine which region a vertex index belongs to (real atlas lookup) ──────
function regionForVertex(vIdx: number): typeof REGIONS[number] | null {
  const lhIdx = vIdx >= RH ? vIdx - RH : vIdx;
  if (lhIdx >= N_LH) return null;
  const roiIdx = VTX_ROI[lhIdx];
  if (roiIdx === 255) return null;
  const roiName = ROI_NAMES_LIST[roiIdx];
  if (!roiName) return null;
  return REGIONS.find(r => (r.rois as readonly string[]).includes(roiName)) ?? null;
}

// ── popup component ───────────────────────────────────────────────────────────
function ROIPopup({
  active,
  onClose,
  canvasSize,
}: {
  active: ActiveROI | null;
  onClose: () => void;
  canvasSize: number;
}) {
  if (!active) return null;
  const { region, score, screenX, screenY } = active;
  // Keep popup inside canvas bounds
  const popW = 280, popH = 200;
  const left = Math.min(screenX + 16, canvasSize - popW - 8);
  const top  = Math.min(screenY - 20, canvasSize - popH - 8);
  const pct  = Math.round(score * 100);
  const [r, g, b] = region.color;
  const cssColor = `rgb(${Math.round(r*255)},${Math.round(g*255)},${Math.round(b*255)})`;
  const barColor = pct > 65 ? "#ff3333" : pct > 40 ? "#ff7700" : cssColor;

  return (
    <motion.div
      key={region.id}
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      transition={{ duration: 0.15 }}
      style={{
        position: "absolute",
        left,
        top,
        width: popW,
        background: "rgba(0,0,0,0.92)",
        border: `1px solid ${cssColor}44`,
        backdropFilter: "blur(16px)",
        padding: "14px 16px",
        fontFamily: "monospace",
        zIndex: 50,
        pointerEvents: "auto",
      }}
    >
      <button
        onClick={onClose}
        style={{ position: "absolute", top: 8, right: 10, background: "none", border: "none", color: "rgba(255,255,255,0.3)", cursor: "pointer", fontSize: 14 }}
      >×</button>

      {/* Region name + colour indicator */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
        <div style={{ width: 8, height: 8, borderRadius: "50%", background: cssColor, boxShadow: `0 0 6px ${cssColor}`, flexShrink: 0 }} />
        <span style={{ fontSize: 11, color: "rgba(255,255,255,0.9)", fontWeight: "bold", lineHeight: 1.3 }}>{region.name}</span>
      </div>

      {/* Score bar */}
      <div style={{ marginBottom: 10 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
          <span style={{ fontSize: 9, color: "rgba(255,255,255,0.4)", letterSpacing: 2 }}>{region.dim.replace(/_/g," ").toUpperCase()}</span>
          <span style={{ fontSize: 11, color: barColor, fontWeight: "bold" }}>{pct}%</span>
        </div>
        <div style={{ height: 3, background: "rgba(255,255,255,0.08)" }}>
          <div style={{ height: "100%", width: `${pct}%`, background: barColor, boxShadow: `0 0 4px ${barColor}`, transition: "width 0.6s ease" }} />
        </div>
      </div>

      {/* Description */}
      <p style={{ fontSize: 10, color: "rgba(255,255,255,0.55)", lineHeight: 1.6, margin: "0 0 8px" }}>{region.desc}</p>

      {/* Brand implication */}
      <div style={{ borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: 8 }}>
        <span style={{ fontSize: 9, color: "rgba(255,255,255,0.3)", letterSpacing: 2 }}>BRAND IMPLICATION </span>
        <p style={{ fontSize: 10, color: barColor, lineHeight: 1.5, margin: "4px 0 0" }}>{region.implication}</p>
      </div>
    </motion.div>
  );
}

// ── main component ────────────────────────────────────────────────────────────
export interface BrainVisualizationProps {
  activations?: number[];
  scrollProgress?: number;
  cognitiveProfile?: Record<string, number>;
  size?: number;
  className?: string;
  colorScheme?: "hot" | "tribe";
  frozen?: boolean;
}

export function BrainVisualization({
  activations,
  scrollProgress = 0,
  cognitiveProfile,
  size = 700,
  className,
  colorScheme = "hot",
  frozen = false,
}: BrainVisualizationProps) {
  const mountRef      = useRef<HTMLDivElement>(null);
  const rendererRef   = useRef<THREE.WebGLRenderer | null>(null);
  const brainRef      = useRef<THREE.Mesh | null>(null);
  const glowRef       = useRef<THREE.Mesh | null>(null);
  const innerLightRef = useRef<THREE.PointLight | null>(null);
  const cameraRef     = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef   = useRef<OrbitControls | null>(null);
  const rafRef        = useRef<number | null>(null);

  const curColors    = useRef<Float32Array | null>(null);
  const tgtColors    = useRef<Float32Array | null>(null);
  const scrollRef    = useRef(0);
  const dragging     = useRef(false);
  const frozenRef    = useRef(frozen);
  // Refs so the async OBJLoader callback can always read the latest prop values
  const activationsRef = useRef<number[] | undefined>(activations);
  const schemeRef      = useRef<"hot" | "tribe">(colorScheme);

  const [activeROI, setActiveROI] = useState<ActiveROI | null>(null);

  useEffect(() => { scrollRef.current = scrollProgress; }, [scrollProgress]);
  useEffect(() => { activationsRef.current = activations; }, [activations]);
  useEffect(() => { schemeRef.current = colorScheme; }, [colorScheme]);

  useEffect(() => {
    frozenRef.current = frozen;
    const ctrl = controlsRef.current;
    if (ctrl) { ctrl.enabled = !frozen; ctrl.autoRotate = !frozen; }
  }, [frozen]);

  // ── Apply live activation colours ─────────────────────────────────────────
  useEffect(() => {
    const mesh = brainRef.current;
    if (!mesh || !activations?.length) return;
    const n = (mesh.geometry as THREE.BufferGeometry).attributes.position.count;
    if (!tgtColors.current || tgtColors.current.length !== n * 3) {
      tgtColors.current = new Float32Array(n * 3);
    }
    const col = new THREE.Color();
    const len = Math.min(activations.length, n);
    const colorFn = colorScheme === "tribe" ? tribeColor : hotColor;
    for (let i = 0; i < len; i++) {
      colorFn(activations[i], col);
      tgtColors.current[i*3] = col.r;
      tgtColors.current[i*3+1] = col.g;
      tgtColors.current[i*3+2] = col.b;
    }
    spreadColors(tgtColors.current, n);
  }, [activations, colorScheme]);

  // ── Apply ROI-based report colours (overrides live after analysis done) ────
  useEffect(() => {
    const mesh = brainRef.current;
    if (!mesh || !cognitiveProfile) return;
    const n = (mesh.geometry as THREE.BufferGeometry).attributes.position.count;
    tgtColors.current = roiColors(cognitiveProfile, n);
  }, [cognitiveProfile]);

  // ── Click handler — raycast → find region → show popup ───────────────────
  const handleClick = useCallback((e: MouseEvent) => {
    const mount = mountRef.current;
    const brain = brainRef.current;
    const camera = cameraRef.current;
    if (!mount || !brain || !camera) return;

    const rect = mount.getBoundingClientRect();
    const nx = ((e.clientX - rect.left) / rect.width)  * 2 - 1;
    const ny = -((e.clientY - rect.top)  / rect.height) * 2 + 1;

    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
    const hits = ray.intersectObject(brain, false);
    if (!hits.length || !hits[0].face) return;

    const face = hits[0].face;
    // Check all three vertices of the hit face
    for (const vi of [face.a, face.b, face.c]) {
      const region = regionForVertex(vi);
      if (region) {
        const score = cognitiveProfile?.[region.dim] ?? 0;
        setActiveROI({
          region,
          score,
          screenX: e.clientX - rect.left,
          screenY: e.clientY - rect.top,
        });
        return;
      }
    }
    setActiveROI(null);
  }, [cognitiveProfile]);

  // ── One-time Three.js scene setup ─────────────────────────────────────────
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    // Scene
    const scene = new THREE.Scene();

    // Camera
    const camera = new THREE.PerspectiveCamera(42, 1, 0.01, 100);
    camera.position.set(0, 0, 3.4);
    cameraRef.current = camera;

    // Renderer
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(size, size);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x000000, 0);
    rendererRef.current = renderer;
    mount.appendChild(renderer.domElement);

    // Orbit controls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping   = true;
    controls.dampingFactor   = 0.055;
    controls.enablePan       = false;
    controls.minDistance     = 1.8;
    controls.maxDistance     = 7;
    controls.autoRotate      = !frozenRef.current;
    controls.autoRotateSpeed = 0.55;
    controls.enabled         = !frozenRef.current;
    controls.addEventListener("start", () => { dragging.current = true;  controls.autoRotate = false; });
    controls.addEventListener("end",   () => {
      setTimeout(() => { dragging.current = false; if (!frozenRef.current) controls.autoRotate = true; }, 2000);
    });
    controlsRef.current = controls;

    // High ambient washes out face-angle lighting differences that cause dark mesh edges;
    // directional lights kept low so they only add gentle depth cues
    scene.add(new THREE.AmbientLight(0xffffff, 1.35));

    const key = new THREE.DirectionalLight(0xfff4ee, 0.20);
    key.position.set(3, 4, 5);
    scene.add(key);

    const fill = new THREE.DirectionalLight(0xeef0ff, 0.15);
    fill.position.set(-4, 2, 4);
    scene.add(fill);

    const rim = new THREE.DirectionalLight(0xaabbff, 0.08);
    rim.position.set(0, -3, -5);
    scene.add(rim);

    const inner = new THREE.PointLight(0x6600ff, 0.0, 3.5);
    inner.position.set(0, 0, 0);
    scene.add(inner);
    innerLightRef.current = inner;

    // Click handler
    renderer.domElement.addEventListener("click", handleClick);

    // Load brain mesh
    new OBJLoader().load("/brain.obj", (obj) => {
      obj.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const geo = child.geometry as THREE.BufferGeometry;
        const n   = geo.attributes.position.count;

        // The OBJ has no vn (vertex normal) lines — Three.js would fall back to
        // flat per-face normals, causing every triangle edge to appear as a hard
        // black seam under Phong lighting. computeVertexNormals() averages each
        // vertex's normal across all adjacent faces, giving smooth shading.
        geo.computeVertexNormals();

        // Default: uniform grey
        const grey = 0.38;
        const colorArr = new Float32Array(n * 3).fill(grey);
        geo.setAttribute("color", new THREE.BufferAttribute(colorArr, 3));
        curColors.current = colorArr;

        child.material = new THREE.MeshPhongMaterial({
          vertexColors: true,
          shininess:    55,
          specular:     new THREE.Color(0x111122),
          side:         THREE.DoubleSide,
        });
        brainRef.current = child;

        // Apply any activations that arrived before the mesh finished loading.
        // Without this, the frozen report brain stays grey because the activation
        // effect already ran with brainRef=null and won't re-fire.
        const preAct = activationsRef.current;
        if (preAct?.length) {
          const t = new Float32Array(n * 3);
          const c = new THREE.Color();
          const fn = schemeRef.current === "tribe" ? tribeColor : hotColor;
          const len = Math.min(preAct.length, n);
          for (let i = 0; i < len; i++) {
            fn(preAct[i], c);
            t[i*3] = c.r; t[i*3+1] = c.g; t[i*3+2] = c.b;
          }
          spreadColors(t, n);
          tgtColors.current = t;
        }

        // Outer glow shell (inverted normals + additive blending)
        const glowGeo = geo.clone();
        const nAttr = glowGeo.attributes.normal as THREE.BufferAttribute | undefined;
        if (nAttr) {
          for (let i = 0; i < nAttr.count; i++) {
            nAttr.setXYZ(i, -nAttr.getX(i), -nAttr.getY(i), -nAttr.getZ(i));
          }
          nAttr.needsUpdate = true;
        }
        const glowMesh = new THREE.Mesh(
          glowGeo,
          new THREE.MeshBasicMaterial({
            color:      0x4400ff,
            transparent: true,
            opacity:    0.0,
            side:       THREE.BackSide,
            blending:   THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        glowMesh.scale.setScalar(1.046);
        glowRef.current = glowMesh;
      });

      // Centre + orient
      const box = new THREE.Box3().setFromObject(obj);
      obj.position.sub(box.getCenter(new THREE.Vector3()));
      obj.rotation.x = -Math.PI * 0.10;
      scene.add(obj);

      // Add glow shell at same position
      const glow = glowRef.current;
      if (glow) {
        glow.position.copy(obj.position);
        glow.rotation.copy(obj.rotation);
        scene.add(glow);
      }
    });

    // Animation loop
    const animate = () => {
      rafRef.current = requestAnimationFrame(animate);
      controls.update();

      const brain = brainRef.current;
      if (brain) {
        // Scroll drives rotation when not dragging
        if (!dragging.current) {
          brain.parent!.rotation.y = scrollRef.current * Math.PI * 2;
        }

        // Smooth colour lerp current → target
        const cur = curColors.current;
        const tgt = tgtColors.current;
        if (cur && tgt) {
          const attr = (brain.geometry as THREE.BufferGeometry).attributes.color as THREE.BufferAttribute;
          let changed = false;
          for (let i = 0; i < cur.length; i++) {
            const next = cur[i] + (tgt[i] - cur[i]) * 0.07;
            if (Math.abs(next - cur[i]) > 0.0003) { cur[i] = next; changed = true; }
          }
          if (changed) attr.needsUpdate = true;
        }

        // Inner light + glow driven by mean vertex brightness
        const il = innerLightRef.current;
        const gm = glowRef.current;
        if (il && cur) {
          const N = Math.min(cur.length / 3, 1800);
          let sum = 0;
          for (let i = 0; i < N; i++) sum += (cur[i*3] + cur[i*3+1] + cur[i*3+2]) / 3;
          const avg = sum / N;
          const heat = Math.pow(Math.max(0, avg - 0.10) / 0.65, 1.6) * 2.4;
          il.intensity = heat;
          il.color.setRGB(0.3 + heat * 0.5, heat * 0.12, 0.9 - heat * 0.6);
          if (gm) {
            const mat = gm.material as THREE.MeshBasicMaterial;
            mat.opacity = Math.min(0.3, avg * 0.5);
            mat.color.setRGB(0.27 + avg, avg * 0.3, 0.9 - avg * 0.9);
          }
        }
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      renderer.domElement.removeEventListener("click", handleClick);
      controls.dispose();
      renderer.dispose();
      if (mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement);
      brainRef.current   = null;
      glowRef.current    = null;
      rendererRef.current = null;
      cameraRef.current  = null;
      controlsRef.current = null;
    };
  }, [size, handleClick]);

  // Compute average activation for background halo
  const avgAct = activations?.length
    ? activations.slice(0, 2000).reduce((a, b) => a + b, 0) / Math.min(activations.length, 2000)
    : 0;

  return (
    <div
      className={className}
      style={{ position: "relative", width: size, height: size, userSelect: "none" }}
    >
      {/* Atmospheric halo */}
      <div style={{
        position: "absolute", inset: 0, borderRadius: "50%", pointerEvents: "none", zIndex: 0,
        background: avgAct > 0.12
          ? `radial-gradient(ellipse at center, rgba(${Math.round(avgAct*200)},${Math.round(avgAct*40)},${Math.round(255-avgAct*240)},${0.10+avgAct*0.16}) 0%, transparent 68%)`
          : "radial-gradient(ellipse at center, rgba(60,0,140,0.08) 0%, transparent 65%)",
        transition: "background 1.4s ease",
      }} />

      {/* Three.js canvas */}
      <div ref={mountRef} style={{ position: "relative", width: size, height: size, zIndex: 1 }} />

      {/* ROI popup */}
      <AnimatePresence>
        {activeROI && (
          <ROIPopup
            key={activeROI.region.id}
            active={activeROI}
            onClose={() => setActiveROI(null)}
            canvasSize={size}
          />
        )}
      </AnimatePresence>

      {/* Cognitive HUD (bottom-left) — one row per cognitive dimension */}
      {cognitiveProfile && (
        <div style={{
          position: "absolute", bottom: 18, left: 18, zIndex: 10,
          background: "rgba(0,0,0,0.75)", border: "1px solid rgba(255,255,255,0.1)",
          padding: "10px 14px", backdropFilter: "blur(12px)", fontFamily: "monospace",
        }}>
          {([
            { dim: "visual_complexity",   label: "VISUAL CORTEX",    color: [0.0, 0.55, 1.0]  },
            { dim: "auditory_demand",     label: "AUDITORY CORTEX",  color: [0.72, 0.0, 0.95] },
            { dim: "language_processing", label: "LANGUAGE NETWORK", color: [1.0, 0.45, 0.0]  },
            { dim: "executive_load",      label: "EXECUTIVE / PFC",  color: [1.0, 0.08, 0.08] },
          ] as const).map(({ dim, label, color }) => {
            const val = cognitiveProfile[dim] ?? 0;
            const pct = Math.round(val * 100);
            const [r,g,b] = color;
            const css = `rgb(${Math.round(r*255)},${Math.round(g*255)},${Math.round(b*255)})`;
            const firstReg = REGIONS.find(reg => reg.dim === dim);
            return (
              <div
                key={dim}
                onClick={() => firstReg && setActiveROI({ region: firstReg, score: val, screenX: 20, screenY: 20 })}
                style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 4, cursor: "pointer" }}
                title={label}
              >
                <div style={{ width: 5, height: 5, borderRadius: "50%", background: css, flexShrink: 0 }} />
                <span style={{ color: "rgba(255,255,255,0.4)", fontSize: 8, width: 110, letterSpacing: 1 }}>
                  {label}
                </span>
                <div style={{ width: 64, height: 2, background: "rgba(255,255,255,0.08)" }}>
                  <div style={{ height: "100%", width: `${pct}%`, background: css, transition: "width 1s ease" }} />
                </div>
                <span style={{ color: css, fontSize: 8, minWidth: 24 }}>{pct}</span>
              </div>
            );
          })}
          <div style={{ fontSize: 8, color: "rgba(255,255,255,0.2)", marginTop: 6, letterSpacing: 1 }}>
            CLICK REGION TO INSPECT
          </div>
        </div>
      )}

      {/* Hint — hidden on frozen brains */}
      {!frozen && (
        <div style={{
          position: "absolute", top: 12, left: "50%", transform: "translateX(-50%)", zIndex: 10,
          color: "rgba(255,255,255,0.18)", fontSize: 8, fontFamily: "monospace", letterSpacing: 2, pointerEvents: "none",
        }}>
          DRAG TO ROTATE · CLICK TO INSPECT REGION
        </div>
      )}
    </div>
  );
}

export default BrainVisualization;
